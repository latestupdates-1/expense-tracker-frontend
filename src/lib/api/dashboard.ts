import { ApiError, apiRequest } from "@/lib/api/client";
import type {
  Category,
  CategorySpendingReport,
  CreateTransactionInput,
  DashboardSummary,
  MonthlyReport,
  RecentTransactions,
  Transaction,
  TransactionType,
} from "@/lib/api/types";

export { ApiError };

/**
 * Typed client for the expense-tracker dashboard and transaction endpoints.
 * Auth is handled by the HttpOnly session cookie via the shared fetch client.
 */

export function getDashboardSummary(): Promise<DashboardSummary> {
  return apiRequest<DashboardSummary>("/api/v1/dashboard/summary");
}

export function getMonthlyReport(year: number, months = 12): Promise<MonthlyReport> {
  const query = new URLSearchParams({ year: String(year), months: String(months) });
  return apiRequest<MonthlyReport>(`/api/v1/dashboard/monthly?${query.toString()}`);
}

export interface CategorySpendingQuery {
  /** Inclusive start date in `YYYY-MM-DD` format (UTC). */
  startDate?: string;
  /** Inclusive end date in `YYYY-MM-DD` format (UTC). */
  endDate?: string;
}

export function getCategorySpending(
  query: CategorySpendingQuery = {},
): Promise<CategorySpendingReport> {
  const params = new URLSearchParams();
  if (query.startDate) params.set("startDate", query.startDate);
  if (query.endDate) params.set("endDate", query.endDate);
  const qs = params.toString();
  return apiRequest<CategorySpendingReport>(
    `/api/v1/dashboard/categories${qs ? `?${qs}` : ""}`,
  );
}

export function getRecentTransactions(limit = 5): Promise<RecentTransactions> {
  const query = new URLSearchParams({ limit: String(limit) });
  return apiRequest<RecentTransactions>(`/api/v1/dashboard/recent?${query.toString()}`);
}

export function getCategories(type?: TransactionType): Promise<{ categories: Category[] }> {
  const query = type ? `?${new URLSearchParams({ type }).toString()}` : "";
  return apiRequest<{ categories: Category[] }>(`/api/v1/categories${query}`);
}

export function createTransaction(
  input: CreateTransactionInput,
): Promise<{ transaction: Transaction }> {
  return apiRequest<{ transaction: Transaction }>("/api/v1/transactions", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
