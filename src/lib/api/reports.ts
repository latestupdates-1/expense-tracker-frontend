import {
  API_BASE_URL,
  ApiError,
  NETWORK_ERROR_STATUS,
  isAbortError,
  refreshSession,
} from "@/lib/api/client";

/**
 * Typed client for `GET /api/v1/reports/export`.
 *
 * The backend generates the whole report (PDF or CSV) and streams it as an
 * attachment. This module only builds the query, surfaces typed errors and
 * hands the returned bytes to the browser as a download; report data is never
 * parsed, stored or logged on the client.
 */

export type ReportExportType = "monthly" | "yearly";
export type ReportExportFormat = "pdf" | "csv";
export type ReportExportKind = "transactions" | "summary" | "categories";

export interface ReportExportParams {
  type: ReportExportType;
  year: number;
  /** 1–12. Sent for monthly exports only; omitted for yearly. */
  month?: number;
  format: ReportExportFormat;
  /** Sent for CSV exports only. */
  kind?: ReportExportKind;
  /** Sent for PDF exports only. */
  includeTransactions?: boolean;
  /** Configured ISO 4217 currency code (from the shared currency config). */
  currency: string;
  /** User's IANA time zone from `Intl.DateTimeFormat().resolvedOptions()`. */
  tz: string;
}

export interface DownloadReportOptions {
  signal?: AbortSignal;
}

export interface DownloadedReport {
  /** File name used for the download (server header or generated fallback). */
  filename: string;
}

interface ReportErrorBody {
  message?: unknown;
  code?: unknown;
  errors?: unknown;
}

const GENERIC_ERROR_MESSAGE = "Request failed";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Builds the export query string. Combination-specific parameters are only
 * included where the endpoint accepts them: `month` for monthly reports,
 * `kind` for CSV and `includeTransactions` for PDF.
 */
export function buildReportExportQuery(
  params: ReportExportParams,
): URLSearchParams {
  const query = new URLSearchParams();
  query.set("type", params.type);
  query.set("year", String(params.year));
  if (params.type === "monthly" && params.month !== undefined) {
    query.set("month", String(params.month));
  }
  query.set("format", params.format);
  if (params.format === "csv" && params.kind) {
    query.set("kind", params.kind);
  }
  if (params.format === "pdf" && params.includeTransactions !== undefined) {
    query.set("includeTransactions", params.includeTransactions ? "true" : "false");
  }
  query.set("currency", params.currency);
  query.set("tz", params.tz);
  return query;
}

/**
 * Mirrors the backend's file naming so a missing or unreadable
 * `Content-Disposition` header still produces a sensible attachment name.
 */
export function generateReportFilename(params: ReportExportParams): string {
  if (params.format === "pdf") {
    return params.type === "monthly"
      ? `my-finance-report-${params.year}-${pad2(params.month ?? 1)}.pdf`
      : `my-finance-report-${params.year}.pdf`;
  }
  if (params.kind === "summary") {
    return `my-finance-summary-${params.year}.csv`;
  }
  const stem = params.kind === "categories" ? "categories" : "transactions";
  return params.type === "monthly"
    ? `my-finance-${stem}-${params.year}-${pad2(params.month ?? 1)}.csv`
    : `my-finance-${stem}-${params.year}.csv`;
}

function sanitizeFilename(value: string): string | null {
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\\/g, "/")
    .trim();
  const base = cleaned.split("/").pop()?.trim() ?? "";
  if (!base || base === "." || base === "..") return null;
  return base;
}

/**
 * Extracts the attachment filename from a `Content-Disposition` header.
 * Prefers the RFC 5987 `filename*=` form (with percent-decoding) and falls
 * back to plain `filename="..."` (quoted or unquoted).
 */
export function parseContentDispositionFilename(
  header: string | null | undefined,
): string | null {
  if (!header) return null;

  const extended = /filename\*\s*=\s*([^;]+)/i.exec(header);
  if (extended?.[1]) {
    let raw = extended[1].trim();
    if (
      (raw.startsWith('"') && raw.endsWith('"')) ||
      (raw.startsWith("'") && raw.endsWith("'"))
    ) {
      raw = raw.slice(1, -1);
    }
    const encodedMatch = /^[^']*'[^']*'(.*)$/.exec(raw);
    const encoded = encodedMatch ? encodedMatch[1] : raw;
    try {
      const safe = sanitizeFilename(decodeURIComponent(encoded));
      if (safe) return safe;
    } catch {
      // Malformed percent-encoding: fall through to plain filename below.
    }
  }

  const plain =
    /(?:^|;)\s*filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|([^;]*))/i.exec(
      header,
    );
  if (plain) {
    const value =
      plain[1] !== undefined
        ? plain[1].replace(/\\(.)/g, "$1")
        : (plain[2] ?? plain[3] ?? "");
    const safe = sanitizeFilename(value);
    if (safe) return safe;
  }

  return null;
}

/** Hands the blob to the browser through a temporary object URL + anchor. */
function triggerBrowserDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    // Revoke after the click has been handled so the download can start.
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }
}

/**
 * Requests a server-generated report and triggers the browser download.
 *
 * Non-OK responses throw an `ApiError` carrying the HTTP status, the
 * machine-readable `code` (when present) and the server's message (or a
 * generic message when the body is not JSON). Aborts are rethrown unchanged so
 * callers can ignore cancelled requests.
 */
export async function downloadReport(
  params: ReportExportParams,
  options: DownloadReportOptions = {},
): Promise<DownloadedReport> {
  const { signal } = options;
  const query = buildReportExportQuery(params).toString();
  let response: Response;

  const sendExport = async (): Promise<Response> => {
    try {
      return await fetch(`${API_BASE_URL}/api/v1/reports/export?${query}`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        signal,
      });
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) throw error;
      throw new ApiError("Could not reach the server", NETWORK_ERROR_STATUS);
    }
  };

  response = await sendExport();
  // Access token expired: renew the session once and retry the download.
  if (response.status === 401 && (await refreshSession())) {
    response = await sendExport();
  }

  if (!response.ok) {
    const payload = (await response.json().catch((error: unknown) => {
      if (signal?.aborted || isAbortError(error)) throw error;
      return null;
    })) as ReportErrorBody | null;

    const fieldErrors = Array.isArray(payload?.errors)
      ? Object.fromEntries(
          payload.errors
            .filter(
              (item): item is { field: string; message: string } =>
                typeof item === "object" &&
                item !== null &&
                typeof (item as { field?: unknown }).field === "string" &&
                typeof (item as { message?: unknown }).message === "string",
            )
            .map((item) => [item.field, item.message]),
        )
      : undefined;
    const message =
      typeof payload?.message === "string" && payload.message.trim()
        ? payload.message.trim()
        : GENERIC_ERROR_MESSAGE;
    const code =
      typeof payload?.code === "string" && payload.code.trim()
        ? payload.code.trim()
        : undefined;

    throw new ApiError(
      message,
      response.status,
      fieldErrors && Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
      code,
    );
  }

  let blob: Blob;
  try {
    blob = await response.blob();
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) throw error;
    throw new ApiError(GENERIC_ERROR_MESSAGE, response.status);
  }

  const filename =
    parseContentDispositionFilename(
      response.headers.get("Content-Disposition"),
    ) ?? generateReportFilename(params);
  triggerBrowserDownload(blob, filename);
  return { filename };
}
