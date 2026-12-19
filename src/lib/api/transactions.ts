import { apiRequest } from "@/lib/api/client";
import type {
  BulkCreateTransactionsResponse,
  BulkDeleteResponse,
  CreateTransactionInput,
  ListTransactionsQuery,
  Transaction,
  TransactionListResponse,
  UpdateTransactionInput,
} from "@/lib/api/types";

/** Backend default for the number of rows accepted by `POST /transactions/bulk`. */
export const BULK_TRANSACTIONS_MAX = 50;

/**
 * Typed client for the transactions collection endpoints.
 * Auth is handled by the HttpOnly session cookie via the shared fetch client.
 */

export interface ListTransactionsOptions {
  /** Cancels the request when a newer filter/summary request takes over. */
  signal?: AbortSignal;
}

export function listTransactions(
  query: ListTransactionsQuery = {},
  options: ListTransactionsOptions = {},
): Promise<TransactionListResponse> {
  const params = new URLSearchParams();
  if (query.type) params.set("type", query.type);
  if (query.categoryId) params.set("categoryId", query.categoryId);
  if (query.startDate) params.set("startDate", query.startDate);
  if (query.endDate) params.set("endDate", query.endDate);
  if (query.search) params.set("search", query.search);
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.sortOrder) params.set("sortOrder", query.sortOrder);

  const search = params.toString();
  return apiRequest<TransactionListResponse>(
    `/api/v1/transactions${search ? `?${search}` : ""}`,
    options.signal ? { signal: options.signal } : undefined,
  );
}

export interface BulkCreateTransactionsOptions {
  /** Cancels the request when the page unmounts. */
  signal?: AbortSignal;
}

export function createTransactionsBulk(
  transactions: CreateTransactionInput[],
  options: BulkCreateTransactionsOptions = {},
): Promise<BulkCreateTransactionsResponse> {
  return apiRequest<BulkCreateTransactionsResponse>("/api/v1/transactions/bulk", {
    method: "POST",
    body: JSON.stringify({ transactions }),
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

export function updateTransaction(
  id: string,
  input: UpdateTransactionInput,
): Promise<{ transaction: Transaction }> {
  return apiRequest<{ transaction: Transaction }>(
    `/api/v1/transactions/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
  );
}

export function deleteTransaction(id: string): Promise<void> {
  return apiRequest<void>(`/api/v1/transactions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function deleteTransactionsBulk(
  ids: string[],
): Promise<BulkDeleteResponse> {
  return apiRequest<BulkDeleteResponse>("/api/v1/transactions/bulk", {
    method: "DELETE",
    body: JSON.stringify({ ids }),
  });
}
