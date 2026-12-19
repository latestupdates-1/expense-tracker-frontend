import type { TransactionType } from "@/lib/api/types";

/**
 * Money formatting helpers. The active currency comes from the signed-in
 * user's saved preference (threaded through `CurrencyProvider`), so every
 * amount, input prefix and chart axis follows the user's currency. Only
 * formatting uses `Intl`; amounts stay decimal strings until the API boundary.
 */

/** Fallback used when no user currency is available or a code is invalid. */
export const DEFAULT_CURRENCY_CODE = "USD";
const DEFAULT_LOCALE = process.env.NEXT_PUBLIC_LOCALE?.trim() || "en-US";

/** A real minus sign (U+2212) rather than a hyphen. */
export const MINUS_SIGN = "\u2212";

/**
 * Currencies where the locale's default symbol differs from local convention.
 * Kept in sync with the currency selector labels.
 */
const CURRENCY_SYMBOL_OVERRIDES: Record<string, string> = {
  RWF: "FRw",
  KES: "KSh",
};

/** Uppercases and validates an ISO 4217 code, falling back to USD. */
export function normalizeCurrencyCode(currency?: string | null): string {
  const candidate = currency?.trim().toUpperCase();
  if (!candidate) return DEFAULT_CURRENCY_CODE;
  try {
    new Intl.NumberFormat(DEFAULT_LOCALE, {
      style: "currency",
      currency: candidate,
    });
    return candidate;
  } catch {
    return DEFAULT_CURRENCY_CODE;
  }
}

/**
 * Parses a decimal string into integer minor units (for example cents) using
 * `BigInt`, so money is never added or subtracted as a floating-point number.
 * Returns `null` when the string is not a plain decimal number.
 */
export function parseDecimalToMinorUnits(
  value: string,
  fractionDigits = 2,
): bigint | null {
  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) return null;

  const [, sign, wholePart, fractionPart = ""] = match;
  const digits = Math.max(0, fractionDigits);
  const scale = 10n ** BigInt(digits);

  // Keep one extra digit so values with more precision than the currency can
  // round half up rather than being silently truncated.
  const paddedFraction = fractionPart.padEnd(digits + 1, "0");
  const keptFraction = paddedFraction.slice(0, digits);
  const nextDigit = paddedFraction.charAt(digits) || "0";

  let minor = BigInt(wholePart) * scale + BigInt(keptFraction || "0");
  if (nextDigit >= "5") minor += 1n;

  return sign === "-" ? -minor : minor;
}

/** Converts integer minor units back to a plain decimal string. */
export function minorUnitsToDecimalString(
  minor: bigint,
  fractionDigits = 2,
): string {
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const digits = Math.max(0, fractionDigits);
  const scale = 10n ** BigInt(digits);
  const whole = absolute / scale;
  const fraction = absolute % scale;
  const fractionPart =
    digits > 0 ? `.${fraction.toString().padStart(digits, "0")}` : "";
  return `${negative ? "-" : ""}${whole.toString()}${fractionPart}`;
}

function toMinorUnits(
  value: string | number,
  fractionDigits: number,
): bigint {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return 0n;
    // Display-only conversion; money arithmetic always uses decimal strings.
    return (
      parseDecimalToMinorUnits(
        value.toFixed(Math.max(0, fractionDigits)),
        fractionDigits,
      ) ?? 0n
    );
  }
  return parseDecimalToMinorUnits(value, fractionDigits) ?? 0n;
}

function formatCompactMagnitude(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/**
 * Compact number for chart axes without a currency symbol: `60K`, `1.2M`, `0`.
 * Display-only; never used for money arithmetic.
 */
export function formatCompactNumber(value: number): string {
  const amount = Number.isFinite(value) ? value : 0;
  const sign = amount < 0 ? MINUS_SIGN : "";
  const absolute = Math.abs(amount);
  if (absolute >= 999_950) {
    return `${sign}${formatCompactMagnitude(absolute / 1_000_000)}M`;
  }
  if (absolute >= 1_000) {
    return `${sign}${formatCompactMagnitude(absolute / 1_000)}K`;
  }
  return `${sign}${formatCompactMagnitude(absolute)}`;
}

interface CurrencyFormatterEntry {
  code: string;
  formatter: Intl.NumberFormat;
  fractionDigits: number;
  symbol: string;
}

const entryCache = new Map<string, CurrencyFormatterEntry>();

function getEntry(currency?: string | null): CurrencyFormatterEntry {
  const code = normalizeCurrencyCode(currency);
  const cached = entryCache.get(code);
  if (cached) return cached;

  const formatter = new Intl.NumberFormat(DEFAULT_LOCALE, {
    style: "currency",
    currency: code,
  });
  const localeSymbol =
    formatter.formatToParts(0).find((part) => part.type === "currency")?.value ??
    code;
  const entry: CurrencyFormatterEntry = {
    code,
    formatter,
    fractionDigits: Math.max(
      0,
      formatter.resolvedOptions().maximumFractionDigits ?? 2,
    ),
    symbol: CURRENCY_SYMBOL_OVERRIDES[code] ?? localeSymbol,
  };
  entryCache.set(code, entry);
  return entry;
}

function formatWithEntry(entry: CurrencyFormatterEntry, value: number): string {
  const override = CURRENCY_SYMBOL_OVERRIDES[entry.code];
  if (!override) return entry.formatter.format(value);
  return entry.formatter
    .formatToParts(value)
    .map((part) => (part.type === "currency" ? override : part.value))
    .join("");
}

interface FormatOptions {
  /** Prefix positive values with `+` (`always`) or leave them unsigned (`auto`). */
  signDisplay?: "auto" | "always";
}

/** Currency formatter bound to one ISO 4217 currency code. */
export interface CurrencyFormatter {
  code: string;
  /** Decimal places used by the active currency (USD → 2, RWF → 0). */
  fractionDigits: number;
  /** Display symbol, e.g. `$`, `€`, `FRw`. */
  symbol: string;
  /** Formats integer minor units as currency, with a real minus sign for negatives. */
  formatMinorUnits(minor: bigint, options?: FormatOptions): string;
  /** Full currency format: `formatCurrency("-1250.00")` → `−$1,250.00`. */
  formatCurrency(value: string | number): string;
  /** Signed currency for transactions and monthly cards: `+$25.50` / `−$25.50`. */
  formatSignedAmount(amount: string | number, type: TransactionType): string;
  /** Formats a signed minor-unit value: `+$…`, `−$…`, or `$0.00` for zero. */
  formatSignedMinorUnits(minor: bigint): string;
  /** Computes income − expenses in integer minor units (no floating-point math). */
  netMinorUnits(income: string | number, expenses: string | number): bigint;
  /** Formats the net of two decimal strings with an explicit sign when non-zero. */
  formatNetAmount(income: string | number, expenses: string | number): string;
  /** Adds decimal amounts in integer minor units and returns a decimal string. */
  addAmounts(...values: string[]): string;
  /** Compact currency for chart axes, e.g. `$8K`, `€1.2M`. */
  formatCompactCurrency(value: number): string;
  parseDecimalToMinorUnits(value: string): bigint | null;
  minorUnitsToDecimalString(minor: bigint): string;
  isNegativeAmount(value: string): boolean;
  isZeroAmount(value: string): boolean;
}

const formatterCache = new Map<string, CurrencyFormatter>();

/**
 * Returns a cached formatter bound to the given user currency. Unknown or
 * missing codes fall back to USD so rendering never throws.
 */
export function createCurrencyFormatter(
  currency?: string | null,
): CurrencyFormatter {
  const entry = getEntry(currency);
  const cached = formatterCache.get(entry.code);
  if (cached) return cached;

  const { fractionDigits, symbol } = entry;
  const toMinor = (value: string | number) => toMinorUnits(value, fractionDigits);

  const formatMinor = (minor: bigint, options?: FormatOptions): string => {
    const negative = minor < 0n;
    const absolute = negative ? -minor : minor;
    // Intl performs locale-aware grouping/symbol placement; display only.
    const formatted = formatWithEntry(
      entry,
      Number(minorUnitsToDecimalString(absolute, fractionDigits)),
    );
    if (negative) return `${MINUS_SIGN}${formatted}`;
    if (minor > 0n && options?.signDisplay === "always") return `+${formatted}`;
    return formatted;
  };

  const formatSignedMinorUnits = (minor: bigint): string => {
    if (minor > 0n) return `+${formatMinor(minor)}`;
    if (minor < 0n) return `${MINUS_SIGN}${formatMinor(-minor)}`;
    return formatMinor(0n);
  };

  const formatter: CurrencyFormatter = {
    code: entry.code,
    fractionDigits,
    symbol,
    formatMinorUnits: formatMinor,
    formatCurrency: (value) => formatMinor(toMinor(value)),
    formatSignedAmount: (amount, type) => {
      const minor = toMinor(amount);
      const absolute = minor < 0n ? -minor : minor;
      const sign = type === "INCOME" ? "+" : MINUS_SIGN;
      return `${sign}${formatMinor(absolute)}`;
    },
    formatSignedMinorUnits,
    netMinorUnits: (income, expenses) => toMinor(income) - toMinor(expenses),
    formatNetAmount: (income, expenses) =>
      formatSignedMinorUnits(toMinor(income) - toMinor(expenses)),
    addAmounts: (...values) =>
      minorUnitsToDecimalString(
        values.reduce<bigint>((sum, value) => sum + toMinor(value), 0n),
        fractionDigits,
      ),
    formatCompactCurrency: (value) => {
      const amount = Number.isFinite(value) ? value : 0;
      const sign = amount < 0 ? MINUS_SIGN : "";
      const absolute = Math.abs(amount);
      if (absolute >= 999_950) {
        return `${sign}${symbol}${formatCompactMagnitude(absolute / 1_000_000)}M`;
      }
      if (absolute >= 1_000) {
        return `${sign}${symbol}${formatCompactMagnitude(absolute / 1_000)}K`;
      }
      return `${sign}${symbol}${Math.round(absolute)}`;
    },
    parseDecimalToMinorUnits: (value) =>
      parseDecimalToMinorUnits(value, fractionDigits),
    minorUnitsToDecimalString: (minor) =>
      minorUnitsToDecimalString(minor, fractionDigits),
    isNegativeAmount: (value) => toMinor(value) < 0n,
    isZeroAmount: (value) => toMinor(value) === 0n,
  };

  formatterCache.set(entry.code, formatter);
  return formatter;
}

/** True when a decimal string represents a value below zero. */
export function isNegativeAmount(value: string, fractionDigits = 2): boolean {
  return toMinorUnits(value, fractionDigits) < 0n;
}

/** True when a decimal string represents zero. */
export function isZeroAmount(value: string, fractionDigits = 2): boolean {
  return toMinorUnits(value, fractionDigits) === 0n;
}
