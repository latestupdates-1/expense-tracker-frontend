/**
 * Types mirroring the backend OpenAPI contract (http://localhost:3000/api/docs-json).
 * Monetary values travel as two-decimal strings and are never converted to
 * floating point for arithmetic — only for display formatting.
 */

export type TransactionType = "INCOME" | "EXPENSE";

export type DateFormat = "DD_MM_YYYY" | "MM_DD_YYYY" | "YYYY_MM_DD";

/** Minimal signed-in identity needed by the application shell. */
export interface CurrentUser {
  id: string;
  name: string;
  email: string;
}

/** Authenticated user profile plus persisted financial preferences. */
export interface AuthUser extends CurrentUser {
  /** Primary ISO 4217 currency code, or null before onboarding picks one. */
  currency: string | null;
  /** Optional ISO 3166-1 alpha-2 country/region code. */
  countryCode: string | null;
  dateFormat: DateFormat;
  onboardingCompleted: boolean;
}

export interface UpdatePreferencesInput {
  currency?: string;
  countryCode?: string | null;
  dateFormat?: DateFormat;
}

export interface CompleteOnboardingInput {
  currency: string;
  countryCode?: string | null;
  dateFormat?: DateFormat;
  removeCategoryIds?: string[];
}

/** `GET /api/v1/dashboard/summary` → `data` */
export interface DashboardSummary {
  totalIncome: string;
  totalExpenses: string;
  balance: string;
  monthlyIncome: string;
  monthlyExpenses: string;
  monthlyBalance: string;
}

/** One entry of `GET /api/v1/dashboard/monthly` → `data.months` */
export interface MonthlySummary {
  month: number;
  year: number;
  totalIncome: string;
  totalExpenses: string;
  /** Monthly net cash flow (income minus expenses) — not an account balance. */
  balance: string;
}

export interface MonthlyReport {
  months: MonthlySummary[];
}

/** One entry of `GET /api/v1/dashboard/categories` → `data.categories` */
export interface CategoryExpense {
  /** Category ID, or `null` for uncategorized expenses. */
  categoryId: string | null;
  /** Category name, or `"Uncategorized"` when `categoryId` is null. */
  categoryName: string;
  totalAmount: string;
  /** Share of total expenses rounded to two decimals (`"60.00"` means 60%). */
  percentage: string;
}

/** `GET /api/v1/dashboard/categories` → `data` */
export interface CategorySpendingReport {
  totalExpenses: string;
  categories: CategoryExpense[];
}

export interface TransactionCategory {
  id: string;
  name: string;
  type: TransactionType;
}

export interface Transaction {
  id: string;
  description: string;
  amount: string;
  type: TransactionType;
  /** Date-only string in `YYYY-MM-DD` format (UTC calendar date). */
  transactionDate: string;
  categoryId: string | null;
  category: TransactionCategory | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecentTransactions {
  transactions: Transaction[];
}

export interface Category {
  id: string;
  name: string;
  description: string | null;
  type: TransactionType;
  createdAt: string;
  updatedAt: string;
}

/** `GET /api/v1/categories` → `data` */
export interface CategoryListResponse {
  categories: Category[];
}

/** `POST /api/v1/categories` or `PATCH /api/v1/categories/:id` / `GET /api/v1/categories/:id` → `data` */
export interface CategoryResponse {
  category: Category;
}

/** `POST /api/v1/categories` request body. */
export interface CreateCategoryInput {
  name: string;
  description?: string;
  type: TransactionType;
}

/** `PATCH /api/v1/categories/:id` request body (at least one field). */
export interface UpdateCategoryInput {
  name?: string;
  /** `null` or a blank string clears the description. */
  description?: string | null;
  type?: TransactionType;
}

/** `POST /api/v1/transactions` request body. */
export interface CreateTransactionInput {
  description: string;
  amount: number;
  type: TransactionType;
  transactionDate: string;
  categoryId?: string | null;
}

/** `DELETE /api/v1/transactions/bulk` and `DELETE /api/v1/categories/bulk` → `data`. */
export interface BulkDeleteResponse {
  deletedCount: number;
}

/** `POST /api/v1/transactions/bulk` → `data` (created in submitted order). */
export interface BulkCreateTransactionsResponse {
  count: number;
  transactions: Transaction[];
}

/** `PATCH /api/v1/transactions/:id` request body (at least one field). */
export interface UpdateTransactionInput {
  description?: string;
  amount?: number;
  type?: TransactionType;
  transactionDate?: string;
  categoryId?: string | null;
}

export type TransactionSortBy = "transactionDate" | "createdAt";
export type TransactionSortOrder = "asc" | "desc";

/** Query parameters accepted by `GET /api/v1/transactions`. */
export interface ListTransactionsQuery {
  type?: TransactionType;
  categoryId?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: TransactionSortBy;
  sortOrder?: TransactionSortOrder;
}

/** `GET /api/v1/transactions` → `data` */
export interface TransactionListResponse {
  transactions: Transaction[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
