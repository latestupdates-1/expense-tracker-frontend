import { ApiError } from "@/lib/api/client";

/**
 * Maps API failures to calm, user-facing messages. Raw backend messages for
 * unexpected failures (5xx, proxy errors, stack traces) are never shown.
 */

export const NETWORK_ERROR_MESSAGE =
  "We couldn't reach the server. Check your internet connection and try again.";
export const GENERIC_ERROR_MESSAGE =
  "Something went wrong on our end. Please try again in a moment.";
const ORIGIN_ERROR_MESSAGE =
  "We couldn't verify that request. Refresh the page and try again.";
const RATE_LIMIT_ERROR_MESSAGE =
  "Too many attempts. Please wait a moment and try again.";

export interface FriendlyError {
  /** Form-level message shown in an alert near the form. */
  message: string;
  /** Optional errors to attach to specific fields. */
  fieldErrors?: Record<string, string>;
  /** True when the session is no longer valid and the user must sign in again. */
  sessionExpired?: boolean;
}

function asApiError(error: unknown): ApiError | null {
  return error instanceof ApiError ? error : null;
}

/** Keeps only known, non-empty field messages from a 400 validation response. */
function pickFieldErrors(
  error: ApiError,
  allowedFields: ReadonlyArray<string>,
): Record<string, string> | undefined {
  if (!error.fieldErrors) return undefined;
  const picked: Record<string, string> = {};
  for (const field of allowedFields) {
    const message = error.fieldErrors[field];
    if (typeof message === "string" && message.trim()) {
      picked[field] = message;
    }
  }
  return Object.keys(picked).length > 0 ? picked : undefined;
}

export function isUnauthorizedError(error: unknown): boolean {
  return asApiError(error)?.status === 401;
}

/* -------------------------------------------------------------------------- */
/* Two-step login and password reset                                          */
/* -------------------------------------------------------------------------- */

export const AUTH_NETWORK_ERROR_MESSAGE =
  "Network error. Check your connection and try again.";
export const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";
export const EMAIL_SEND_FAILED_MESSAGE =
  "We couldn't send your verification code. Please try again in a moment.";
export const OTP_SESSION_EXPIRED_MESSAGE =
  "Your verification session expired. Please sign in again.";
export const OTP_TOO_MANY_ATTEMPTS_MESSAGE =
  "Too many incorrect attempts. Please sign in again.";
export const OTP_VERIFY_ERROR_MESSAGE = "Couldn't verify the code. Please try again.";
export const RESET_CODE_INVALID_MESSAGE =
  "That code is invalid or has expired. Request a new one if needed.";
export const RESEND_GENERIC_ERROR_MESSAGE = "Couldn't send a new code. Please try again.";
export const FORGOT_PASSWORD_GENERIC_ERROR_MESSAGE =
  "We couldn't send a code right now. Please try again in a moment.";
export const RESET_PASSWORD_GENERIC_ERROR_MESSAGE =
  "We couldn't reset your password right now. Please try again in a moment.";

const DEFAULT_RETRY_AFTER_SECONDS = 60;

function retryAfterFrom(apiError: ApiError): number {
  return Math.max(1, Math.ceil(apiError.retryAfterSeconds ?? DEFAULT_RETRY_AFTER_SECONDS));
}

export interface LoginErrorMapping extends FriendlyError {
  /** Set for 429 responses; the caller shows a live countdown until it expires. */
  rateLimitSeconds?: number;
}

export function mapLoginError(error: unknown): LoginErrorMapping {
  const apiError = asApiError(error);
  if (!apiError) return { message: GENERIC_ERROR_MESSAGE };

  if (apiError.status === 0) return { message: AUTH_NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) return { message: INVALID_CREDENTIALS_MESSAGE };
  if (apiError.status === 400) {
    const fieldErrors = pickFieldErrors(apiError, ["email", "password"]);
    return {
      message: "Please check the highlighted fields and try again.",
      fieldErrors,
    };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 429) {
    return { message: "", rateLimitSeconds: retryAfterFrom(apiError) };
  }
  if (apiError.status === 503 || apiError.code === "EMAIL_SEND_FAILED") {
    return { message: EMAIL_SEND_FAILED_MESSAGE };
  }
  return { message: GENERIC_ERROR_MESSAGE };
}

export type VerifyOtpErrorMapping =
  | { kind: "invalid"; attemptsRemaining: number }
  | { kind: "expired" }
  | { kind: "too-many-attempts" }
  | { kind: "rate-limited"; retryAfterSeconds: number }
  | { kind: "error"; message: string };

export function mapVerifyOtpError(error: unknown): VerifyOtpErrorMapping {
  const apiError = asApiError(error);
  if (!apiError) return { kind: "error", message: OTP_VERIFY_ERROR_MESSAGE };

  if (apiError.status === 0 || apiError.status >= 500) {
    return { kind: "error", message: OTP_VERIFY_ERROR_MESSAGE };
  }
  if (apiError.code === "OTP_INVALID" || (apiError.status === 400 && apiError.attemptsRemaining !== undefined)) {
    return {
      kind: "invalid",
      attemptsRemaining:
        apiError.attemptsRemaining !== undefined
          ? Math.max(0, apiError.attemptsRemaining)
          : 1,
    };
  }
  if (apiError.code === "OTP_TOO_MANY_ATTEMPTS") {
    return { kind: "too-many-attempts" };
  }
  if (apiError.code === "CHALLENGE_EXPIRED" || apiError.status === 401) {
    return { kind: "expired" };
  }
  if (apiError.status === 429) {
    return { kind: "rate-limited", retryAfterSeconds: retryAfterFrom(apiError) };
  }
  return { kind: "error", message: OTP_VERIFY_ERROR_MESSAGE };
}

export type ResendOtpErrorMapping =
  | { kind: "cooldown"; retryAfterSeconds: number }
  | { kind: "limit" }
  | { kind: "expired" }
  | { kind: "error"; message: string };

export function mapResendOtpError(error: unknown): ResendOtpErrorMapping {
  const apiError = asApiError(error);
  if (!apiError) return { kind: "error", message: RESEND_GENERIC_ERROR_MESSAGE };

  if (apiError.code === "OTP_RESEND_LIMIT") return { kind: "limit" };
  if (apiError.code === "OTP_RESEND_COOLDOWN") {
    return { kind: "cooldown", retryAfterSeconds: retryAfterFrom(apiError) };
  }
  if (apiError.code === "CHALLENGE_EXPIRED" || apiError.status === 401) {
    return { kind: "expired" };
  }
  if (apiError.status === 429 && apiError.retryAfterSeconds !== undefined) {
    return { kind: "cooldown", retryAfterSeconds: retryAfterFrom(apiError) };
  }
  if (apiError.code === "EMAIL_SEND_FAILED" || apiError.status === 503) {
    return { kind: "error", message: EMAIL_SEND_FAILED_MESSAGE };
  }
  return { kind: "error", message: RESEND_GENERIC_ERROR_MESSAGE };
}

export function mapForgotPasswordError(error: unknown): LoginErrorMapping {
  const apiError = asApiError(error);
  if (!apiError) return { message: GENERIC_ERROR_MESSAGE };

  if (apiError.status === 0) return { message: AUTH_NETWORK_ERROR_MESSAGE };
  if (apiError.status === 400) {
    const fieldErrors = pickFieldErrors(apiError, ["email"]);
    return {
      message: "Please check the highlighted fields and try again.",
      fieldErrors,
    };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 429) {
    return { message: "", rateLimitSeconds: retryAfterFrom(apiError) };
  }
  return { message: FORGOT_PASSWORD_GENERIC_ERROR_MESSAGE };
}

export type ResetPasswordErrorMapping =
  | { kind: "code-invalid" }
  | { kind: "fields"; message: string; fieldErrors: Record<string, string> }
  | { kind: "rate-limited"; retryAfterSeconds: number }
  | { kind: "error"; message: string };

export function mapResetPasswordError(error: unknown): ResetPasswordErrorMapping {
  const apiError = asApiError(error);
  if (!apiError) {
    return { kind: "error", message: RESET_PASSWORD_GENERIC_ERROR_MESSAGE };
  }

  if (apiError.status === 0) {
    return { kind: "error", message: AUTH_NETWORK_ERROR_MESSAGE };
  }
  if (apiError.code === "RESET_CODE_INVALID") return { kind: "code-invalid" };
  if (apiError.status === 429) {
    return { kind: "rate-limited", retryAfterSeconds: retryAfterFrom(apiError) };
  }
  if (apiError.status === 400) {
    const fieldErrors = pickFieldErrors(apiError, ["code", "newPassword", "email"]);
    if (fieldErrors) {
      return {
        kind: "fields",
        message: "Please check the highlighted fields and try again.",
        fieldErrors,
      };
    }
    return { kind: "error", message: RESET_PASSWORD_GENERIC_ERROR_MESSAGE };
  }
  if (apiError.status === 403) return { kind: "error", message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status >= 500) {
    return { kind: "error", message: RESET_PASSWORD_GENERIC_ERROR_MESSAGE };
  }
  return { kind: "error", message: RESET_PASSWORD_GENERIC_ERROR_MESSAGE };
}

export function mapRegisterError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) return { message: GENERIC_ERROR_MESSAGE };

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 409) {
    const fieldErrors = pickFieldErrors(apiError, ["email"]);
    return {
      message: "An account with this email already exists. Try signing in instead.",
      fieldErrors: fieldErrors ?? {
        email: "This email is already registered",
      },
    };
  }
  if (apiError.status === 400) {
    const fieldErrors = pickFieldErrors(apiError, ["name", "email", "password"]);
    return {
      message: "Please check the highlighted fields and try again.",
      fieldErrors,
    };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 429) return { message: RATE_LIMIT_ERROR_MESSAGE };
  return { message: GENERIC_ERROR_MESSAGE };
}

export function mapPreferencesError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) return { message: GENERIC_ERROR_MESSAGE };

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 400) {
    return { message: "Please check your preferences and try again." };
  }
  return {
    message: "We couldn't save your preferences right now. Please try again in a moment.",
  };
}

const SAVE_TRANSACTION_FALLBACK_MESSAGE =
  "We couldn't save the transaction. Please try again.";
const CATEGORY_MISSING_MESSAGE =
  "That category is no longer available. Choose another category or leave it uncategorized.";

/** First non-empty validation message from a 400 response, if any. */
function firstFieldErrorMessage(error: ApiError): string | null {
  if (!error.fieldErrors) return null;
  for (const message of Object.values(error.fieldErrors)) {
    if (typeof message === "string" && message.trim()) return message.trim();
  }
  return null;
}

/** Server messages safe to show as-is (skips generic framework defaults). */
function isUsefulServerMessage(message: string): boolean {
  const trimmed = message.trim().toLowerCase();
  return (
    trimmed.length > 0 &&
    trimmed !== "bad request" &&
    trimmed !== "request failed" &&
    trimmed !== "validation failed"
  );
}

export function mapCreateTransactionError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) return { message: SAVE_TRANSACTION_FALLBACK_MESSAGE };

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 404) {
    return {
      message: CATEGORY_MISSING_MESSAGE,
      fieldErrors: { categoryId: CATEGORY_MISSING_MESSAGE },
    };
  }
  if (apiError.status === 400) {
    const message =
      firstFieldErrorMessage(apiError) ??
      (isUsefulServerMessage(apiError.message) ? apiError.message.trim() : null);
    return {
      message: message ?? "Please check the transaction details and try again.",
    };
  }
  return { message: SAVE_TRANSACTION_FALLBACK_MESSAGE };
}

export function mapUpdateTransactionError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) {
    return { message: "We couldn't update the transaction. Please try again." };
  }

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 404) {
    if (apiError.message.toLowerCase().includes("transaction not found")) {
      return {
        message:
          "This transaction no longer exists. It may have been deleted. Refresh the list to see the latest transactions.",
      };
    }
    return {
      message: CATEGORY_MISSING_MESSAGE,
      fieldErrors: { categoryId: CATEGORY_MISSING_MESSAGE },
    };
  }
  if (apiError.status === 400) {
    const message =
      firstFieldErrorMessage(apiError) ??
      (isUsefulServerMessage(apiError.message) ? apiError.message.trim() : null);
    return {
      message: message ?? "Please check the transaction details and try again.",
    };
  }
  return { message: "We couldn't update the transaction. Please try again." };
}

export function mapDeleteTransactionError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) {
    return { message: "We couldn't delete the transaction. Please try again." };
  }

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 404) {
    return {
      message:
        "This transaction no longer exists. It may already have been deleted.",
    };
  }
  if (apiError.status >= 500) return { message: GENERIC_ERROR_MESSAGE };
  return { message: "We couldn't delete the transaction. Please try again." };
}

export function mapTransactionListError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) {
    return { message: "We couldn't load your transactions right now." };
  }

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 400) {
    return { message: "Please check your filters and try again." };
  }
  if (apiError.status >= 500) return { message: GENERIC_ERROR_MESSAGE };
  return { message: "We couldn't load your transactions right now." };
}

const MONTHLY_REPORT_FALLBACK_MESSAGE =
  "We couldn't load your yearly overview right now.";
const CATEGORY_SPENDING_FALLBACK_MESSAGE =
  "We couldn't load spending by category right now.";

export function mapMonthlyReportError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) return { message: MONTHLY_REPORT_FALLBACK_MESSAGE };

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 400) {
    return { message: "Please check the selected year and try again." };
  }
  if (apiError.status >= 500) return { message: GENERIC_ERROR_MESSAGE };
  return { message: MONTHLY_REPORT_FALLBACK_MESSAGE };
}

export function mapCategorySpendingError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) return { message: CATEGORY_SPENDING_FALLBACK_MESSAGE };

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 400) {
    const message =
      firstFieldErrorMessage(apiError) ??
      (isUsefulServerMessage(apiError.message) ? apiError.message.trim() : null);
    return { message: message ?? "Please check your date range and try again." };
  }
  if (apiError.status >= 500) return { message: GENERIC_ERROR_MESSAGE };
  return { message: CATEGORY_SPENDING_FALLBACK_MESSAGE };
}

const SAVE_CATEGORY_FALLBACK_MESSAGE =
  "We couldn't save the category. Please try again.";
const UPDATE_CATEGORY_FALLBACK_MESSAGE =
  "We couldn't update the category. Please try again.";
const DUPLICATE_CATEGORY_MESSAGE =
  "A category with this name already exists.";
const DUPLICATE_CATEGORY_FIELD_MESSAGE =
  "A category with this name already exists.";
const CATEGORY_TYPE_IN_USE_MESSAGE =
  "This category is used by existing transactions, so its type can't be changed.";
const CATEGORY_TYPE_IN_USE_FIELD_MESSAGE =
  "Type can't be changed while transactions use this category.";
const CATEGORY_NOT_FOUND_MESSAGE =
  "This category no longer exists. It may have been deleted. Refresh the list to see the latest categories.";

function isCategoryTypeInUseMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("type cannot be changed") ||
    normalized.includes("transactions reference")
  );
}

function mapCategoryValidationError(
  apiError: ApiError,
  fallbackMessage: string,
): FriendlyError {
  const fieldErrors = pickFieldErrors(apiError, ["name", "description", "type"]);
  if (fieldErrors) {
    return {
      message: "Please check the highlighted fields and try again.",
      fieldErrors,
    };
  }
  const message = isUsefulServerMessage(apiError.message)
    ? apiError.message.trim()
    : null;
  return { message: message ?? fallbackMessage };
}

export function mapCategoryListError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) {
    return { message: "We couldn't load your categories right now." };
  }

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 400) {
    return { message: "Please check your filters and try again." };
  }
  if (apiError.status >= 500) return { message: GENERIC_ERROR_MESSAGE };
  return { message: "We couldn't load your categories right now." };
}

export function mapCreateCategoryError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) return { message: SAVE_CATEGORY_FALLBACK_MESSAGE };

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 409) {
    return {
      message: DUPLICATE_CATEGORY_MESSAGE,
      fieldErrors: { name: DUPLICATE_CATEGORY_FIELD_MESSAGE },
    };
  }
  if (apiError.status === 400) {
    return mapCategoryValidationError(
      apiError,
      "Please check the category details and try again.",
    );
  }
  return { message: SAVE_CATEGORY_FALLBACK_MESSAGE };
}

export function mapUpdateCategoryError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) return { message: UPDATE_CATEGORY_FALLBACK_MESSAGE };

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 404) return { message: CATEGORY_NOT_FOUND_MESSAGE };
  if (apiError.status === 409) {
    if (isCategoryTypeInUseMessage(apiError.message)) {
      return {
        message: CATEGORY_TYPE_IN_USE_MESSAGE,
        fieldErrors: { type: CATEGORY_TYPE_IN_USE_FIELD_MESSAGE },
      };
    }
    return {
      message: DUPLICATE_CATEGORY_MESSAGE,
      fieldErrors: { name: DUPLICATE_CATEGORY_FIELD_MESSAGE },
    };
  }
  if (apiError.status === 400) {
    return mapCategoryValidationError(
      apiError,
      "Please check the category details and try again.",
    );
  }
  return { message: UPDATE_CATEGORY_FALLBACK_MESSAGE };
}

export function mapDeleteCategoryError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) {
    return { message: "We couldn't delete the category. Please try again." };
  }

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 404) {
    return {
      message: "This category no longer exists. It may already have been deleted.",
    };
  }
  if (apiError.status >= 500) return { message: GENERIC_ERROR_MESSAGE };
  return { message: "We couldn't delete the category. Please try again." };
}

export const REPORT_EXPORT_NO_DATA_MESSAGE = "No transactions in this period.";
export const REPORT_EXPORT_GENERIC_MESSAGE =
  "Couldn't generate the report. Please try again.";
export const REPORT_EXPORT_TOO_MANY_HELPER =
  "Try a shorter period, or export without the transaction list.";
export const REPORT_EXPORT_RATE_LIMIT_MESSAGE =
  "Too many exports at once. Please wait a moment and try again.";
const REPORT_EXPORT_VALIDATION_FALLBACK =
  "Please check the report options and try again.";

export interface ReportExportFriendlyError {
  message: string;
  /** Optional second line with a concrete next step. */
  helper?: string;
  /** True when a Retry action should be offered (network or 5xx failures). */
  retryable?: boolean;
  /** True when the session is no longer valid and the user must sign in again. */
  sessionExpired?: boolean;
}

export function mapReportExportError(error: unknown): ReportExportFriendlyError {
  const apiError = asApiError(error);
  if (!apiError) {
    return { message: REPORT_EXPORT_GENERIC_MESSAGE, retryable: true };
  }

  if (apiError.status === 0 || apiError.status >= 500) {
    return { message: REPORT_EXPORT_GENERIC_MESSAGE, retryable: true };
  }
  if (apiError.status === 401) {
    return {
      message: "Your session has expired. Please sign in again.",
      sessionExpired: true,
    };
  }
  if (apiError.status === 400) {
    const message =
      firstFieldErrorMessage(apiError) ??
      (isUsefulServerMessage(apiError.message) ? apiError.message.trim() : null);
    return { message: message ?? REPORT_EXPORT_VALIDATION_FALLBACK };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 422) {
    if (apiError.code === "NO_DATA") {
      return { message: REPORT_EXPORT_NO_DATA_MESSAGE };
    }
    if (apiError.code === "TOO_MANY_TRANSACTIONS") {
      return {
        message: isUsefulServerMessage(apiError.message)
          ? apiError.message.trim()
          : "Too many transactions for this export.",
        helper: REPORT_EXPORT_TOO_MANY_HELPER,
      };
    }
    return {
      message: isUsefulServerMessage(apiError.message)
        ? apiError.message.trim()
        : REPORT_EXPORT_GENERIC_MESSAGE,
    };
  }
  if (apiError.status === 429) {
    return { message: REPORT_EXPORT_RATE_LIMIT_MESSAGE };
  }
  if (apiError.status > 400 && apiError.status < 500) {
    const message =
      firstFieldErrorMessage(apiError) ??
      (isUsefulServerMessage(apiError.message) ? apiError.message.trim() : null);
    return { message: message ?? REPORT_EXPORT_GENERIC_MESSAGE };
  }
  return { message: REPORT_EXPORT_GENERIC_MESSAGE, retryable: true };
}

/* -------------------------------------------------------------------------- */
/* Bulk transaction entry                                                      */
/* -------------------------------------------------------------------------- */

export const BULK_UNCONFIRMED_MESSAGE =
  "We couldn't confirm whether your transactions were saved. Open Transactions to check before trying again, to avoid duplicates.";
export const BULK_GENERIC_SAVE_MESSAGE =
  "Couldn't save your transactions. Please try again.";
export const BULK_LIMIT_EXCEEDED_MESSAGE =
  "You can add up to 50 transactions at a time.";
export const BULK_EMPTY_CODE = "BULK_EMPTY";
export const BULK_LIMIT_EXCEEDED_CODE = "BULK_LIMIT_EXCEEDED";
export const BULK_VALIDATION_FAILED_CODE = "BULK_VALIDATION_FAILED";

export interface BulkValidationErrorDetail {
  /** Zero-based index into the submitted rows array. */
  index: number;
  field: string;
  message: string;
}

export type BulkCreateErrorMapping =
  | { kind: "session-expired"; message: string }
  | { kind: "validation"; message: string; errors: BulkValidationErrorDetail[] }
  | { kind: "unconfirmed"; message: string }
  | { kind: "retry"; message: string }
  | { kind: "notice"; message: string };

/**
 * Maps failures of `POST /api/v1/transactions/bulk`:
 * - network/5xx: the write may or may not have happened → "unconfirmed" banner
 *   with a link to Transactions and a retry action;
 * - 401: existing session-expired redirect;
 * - 400 BULK_VALIDATION_FAILED: per-row errors (mapped back by the page);
 * - 400 BULK_EMPTY / BULK_LIMIT_EXCEEDED and other 4xx: message banner.
 */
export function mapBulkCreateTransactionsError(
  error: unknown,
): BulkCreateErrorMapping {
  const apiError = asApiError(error);
  if (!apiError) {
    return { kind: "retry", message: BULK_GENERIC_SAVE_MESSAGE };
  }
  if (apiError.status === 0 || apiError.status >= 500) {
    return { kind: "unconfirmed", message: BULK_UNCONFIRMED_MESSAGE };
  }
  if (apiError.status === 401) {
    return {
      kind: "session-expired",
      message: "Your session has expired. Please sign in again.",
    };
  }
  if (apiError.status === 400 && apiError.code === BULK_VALIDATION_FAILED_CODE) {
    const errors: BulkValidationErrorDetail[] = [];
    for (const entry of apiError.details ?? []) {
      if (
        typeof entry.index !== "number" ||
        !Number.isInteger(entry.index) ||
        entry.index < 0
      ) {
        continue;
      }
      const message = entry.message.trim();
      if (!message) continue;
      errors.push({ index: entry.index, field: entry.field, message });
    }
    if (errors.length > 0) {
      return {
        kind: "validation",
        message: "Some transactions need attention.",
        errors,
      };
    }
    return { kind: "retry", message: BULK_GENERIC_SAVE_MESSAGE };
  }
  if (
    apiError.status === 400 &&
    (apiError.code === BULK_LIMIT_EXCEEDED_CODE ||
      apiError.code === BULK_EMPTY_CODE)
  ) {
    const fallback =
      apiError.code === BULK_LIMIT_EXCEEDED_CODE
        ? BULK_LIMIT_EXCEEDED_MESSAGE
        : "Add at least one transaction.";
    return {
      kind: "notice",
      message: isUsefulServerMessage(apiError.message)
        ? apiError.message.trim()
        : fallback,
    };
  }
  return { kind: "retry", message: BULK_GENERIC_SAVE_MESSAGE };
}

export function mapOnboardingError(error: unknown): FriendlyError {
  const apiError = asApiError(error);
  if (!apiError) return { message: GENERIC_ERROR_MESSAGE };

  if (apiError.status === 0) return { message: NETWORK_ERROR_MESSAGE };
  if (apiError.status === 401) {
    return { message: "Your session has expired. Please sign in again.", sessionExpired: true };
  }
  if (apiError.status === 403) return { message: ORIGIN_ERROR_MESSAGE };
  if (apiError.status === 400) {
    return { message: "Please check your preferences and try again." };
  }
  return {
    message:
      "We couldn't finish setting up your account right now. Your answers are still here—please try again.",
  };
}
