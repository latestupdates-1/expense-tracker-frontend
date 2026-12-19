/**
 * Shared fetch client for the expense-tracker backend.
 *
 * The backend authenticates with HttpOnly `access_token` and `refresh_token`
 * cookies, so browser requests are always sent with `credentials: "include"`.
 * Frontend code never reads or stores the cookies. When an API call returns
 * 401 because the access token expired, the client calls `/auth/refresh` once
 * (shared across concurrent calls) and retries the request. Responses use the
 * envelope `{ success, message, data }`; failures use
 * `{ success: false, message, errors? }`.
 */

/**
 * Browser requests are made to the frontend's own origin (`/api/v1/...`).
 * `next.config.ts` rewrites `/api/*` to the backend, so auth cookies are
 * first-party and production needs no CORS or Public Suffix List workarounds.
 * Server Components use the absolute backend URL directly.
 */
export const API_BASE_URL = "";

interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}

/** One entry of a backend `errors` array. Bulk endpoints add a zero-based `index`. */
export interface ApiErrorDetail {
  field: string;
  message: string;
  index?: number;
}

interface ApiFailure {
  success: false;
  message: string;
  errors?: ApiErrorDetail[];
  code?: string;
  /** Structured error context (for example `attemptsRemaining`, `retryAfterSeconds`). */
  data?: Record<string, unknown>;
  retryAfterSeconds?: number;
}

/** Status `0` represents a request that never reached the server. */
export const NETWORK_ERROR_STATUS = 0;

/** True when a fetch was cancelled through an `AbortSignal`. */
export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function readNonNegativeInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : undefined;
}

function readPositiveNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;
  /** Optional machine-readable error code (for example `NO_DATA`). */
  readonly code?: string;
  /** Raw `errors` entries, preserving per-row `index` values for bulk endpoints. */
  readonly details?: ApiErrorDetail[];
  /** Raw `data` object from an error envelope, when present. */
  readonly data?: Record<string, unknown>;
  /** Remaining code attempts from auth OTP failures (`data.attemptsRemaining`). */
  readonly attemptsRemaining?: number;
  /** Seconds before an auth rate limit or cooldown clears (`data.retryAfterSeconds`). */
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    fieldErrors?: Record<string, string>,
    code?: string,
    details?: ApiErrorDetail[],
    data?: Record<string, unknown>,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.code = code;
    this.details = details;
    this.data = data;
    this.attemptsRemaining = readNonNegativeInteger(data?.attemptsRemaining);
    this.retryAfterSeconds =
      readPositiveNumber(data?.retryAfterSeconds) ??
      readPositiveNumber(retryAfterSeconds);
  }
}

/** One refresh request at a time; concurrent 401s share the same promise. */
let refreshInFlight: Promise<boolean> | null = null;

/**
 * Asks the backend to rotate the refresh token and set new auth cookies.
 * Returns true when the session was renewed. Never throws.
 */
export function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json" },
      cache: "no-store",
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

const NO_REFRESH_PATHS = [
  "/api/v1/auth/login",
  "/api/v1/auth/login/verify-otp",
  "/api/v1/auth/login/resend-otp",
  "/api/v1/auth/refresh",
  "/api/v1/auth/register",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/reset-password",
  "/api/v1/auth/logout",
];

/** Auth endpoints must not trigger a refresh-and-retry loop. */
function canRefreshFor(path: string): boolean {
  return !NO_REFRESH_PATHS.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}?`),
  );
}

async function sendRequest(path: string, init?: RequestInit): Promise<Response> {
  const signal = init?.signal ?? undefined;
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
      cache: "no-store",
    });
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) throw error;
    throw new ApiError("Could not reach the server", NETWORK_ERROR_STATUS);
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response = await sendRequest(path, init);

  // Access token expired: renew it once and retry the same request. The retry
  // is single-use so a still-failing request can never loop.
  if (response.status === 401 && canRefreshFor(path)) {
    if (await refreshSession()) {
      response = await sendRequest(path, init);
    }
  }

  // Some endpoints (for example DELETE) succeed with 204 No Content.
  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccess<T>
    | ApiFailure
    | null;

  if (!response.ok || !payload || !payload.success) {
    const failure = payload && !payload.success ? payload : null;
    const details = Array.isArray(failure?.errors)
      ? failure.errors.filter(
          (entry): entry is ApiErrorDetail =>
            typeof entry === "object" &&
            entry !== null &&
            typeof entry.field === "string" &&
            typeof entry.message === "string",
        )
      : undefined;
    // Indexed (bulk) errors must stay per-row instead of collapsing into one
    // field key. Non-indexed endpoints keep their existing field error map.
    const plainErrors = details?.filter(
      (error) => typeof error.index !== "number",
    );
    const fieldErrors =
      plainErrors && plainErrors.length > 0
        ? Object.fromEntries(
            plainErrors.map((error) => [error.field, error.message]),
          )
        : undefined;
    const rawData = failure?.data;
    const data =
      typeof rawData === "object" && rawData !== null && !Array.isArray(rawData)
        ? rawData
        : undefined;
    const topLevelCode =
      typeof failure?.code === "string" && failure.code.trim()
        ? failure.code.trim()
        : undefined;
    const dataCode =
      typeof data?.code === "string" && data.code.trim()
        ? data.code.trim()
        : undefined;
    const code = topLevelCode ?? dataCode;
    throw new ApiError(
      failure?.message ?? "Request failed",
      response.status,
      fieldErrors,
      code,
      details,
      data,
      failure?.retryAfterSeconds,
    );
  }

  return payload.data;
}
