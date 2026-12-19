import type {
  CreateTransactionInput,
  TransactionType,
} from "@/lib/api/types";
import {
  minorUnitsToDecimalString,
  parseDecimalToMinorUnits,
} from "@/lib/currency";
import { toDateInputValue } from "@/lib/date";

/**
 * Shared transaction form rules extracted from the Add/Edit Transaction dialog
 * so bulk entry validates and sanitizes inputs exactly like the single form.
 * Amounts stay decimal strings; arithmetic uses BigInt minor units.
 */

/** Backend DECIMAL(12, 2) ceiling: 9999999999.99. */
const MAX_AMOUNT_WHOLE = 9_999_999_999n;
export const MAX_AMOUNT_INTEGER_DIGITS = 12;
export const MAX_DESCRIPTION_LENGTH = 255;

export interface TransactionFormValues {
  type: TransactionType;
  amount: string;
  description: string;
  categoryId: string;
  transactionDate: string;
}

export type TransactionFormFieldName = "amount" | "description" | "transactionDate";
export type TransactionFormErrors = Partial<Record<TransactionFormFieldName, string>>;

export interface ValidationContext {
  fractionDigits: number;
  amountPattern: RegExp;
  maxAmountMinor: bigint;
}

export function amountPattern(fractionDigits: number): RegExp {
  return fractionDigits > 0
    ? new RegExp(`^\\d+(\\.\\d{1,${fractionDigits}})?$`)
    : /^\d+$/;
}

/** The backend ceiling expressed in the active currency's minor units. */
export function maxAmountMinorUnits(fractionDigits: number): bigint {
  const digits = Math.max(0, fractionDigits);
  const scale = 10n ** BigInt(digits);
  const whole = MAX_AMOUNT_WHOLE * scale;
  if (digits === 0) return whole;
  if (digits === 1) return whole + 9n;
  return whole + 99n * 10n ** BigInt(digits - 2);
}

export function createValidationContext(fractionDigits: number): ValidationContext {
  return {
    fractionDigits,
    amountPattern: amountPattern(fractionDigits),
    maxAmountMinor: maxAmountMinorUnits(fractionDigits),
  };
}

/** Converts an API amount string into a value editable for the active currency. */
export function amountForInput(amount: string, fractionDigits: number): string {
  const minor = parseDecimalToMinorUnits(amount, fractionDigits);
  return minor === null ? amount : minorUnitsToDecimalString(minor, fractionDigits);
}

/** Local calendar date offset from today (`0` = today, `-1` = yesterday). */
export function localDateValue(daysOffset = 0): string {
  const now = new Date();
  return toDateInputValue(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysOffset),
  );
}

/**
 * Strips everything except digits and a single decimal separator, caps the
 * decimals to the currency's fraction digits and the integer part to
 * `MAX_AMOUNT_INTEGER_DIGITS`, and removes redundant leading zeros.
 * The value always stays a string.
 */
export function sanitizeAmountInput(
  raw: string,
  fractionDigits: number,
  maxIntegerDigits = MAX_AMOUNT_INTEGER_DIGITS,
): string {
  const stripped = raw.replace(/[^\d.]/g, "");

  if (fractionDigits <= 0) {
    return stripped
      .replace(/\./g, "")
      .replace(/^0+(?=\d)/, "")
      .slice(0, maxIntegerDigits);
  }

  const firstDot = stripped.indexOf(".");
  let whole = firstDot === -1 ? stripped : stripped.slice(0, firstDot);
  let fraction: string | null =
    firstDot === -1 ? null : stripped.slice(firstDot + 1).replace(/\./g, "");

  whole = whole.replace(/^0+(?=\d)/, "").slice(0, maxIntegerDigits);

  if (fraction === null) return whole;
  fraction = fraction.slice(0, fractionDigits);
  if (whole === "" && fraction === "") return "";
  if (whole === "") whole = "0";
  return `${whole}.${fraction}`;
}

export function isValidDateInputValue(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/**
 * Validates a transaction form. Amount checks run on decimal strings + BigInt
 * minor units only — no floating-point parsing of money.
 */
export function validateTransactionForm(
  values: TransactionFormValues,
  context: ValidationContext,
): TransactionFormErrors {
  const errors: TransactionFormErrors = {};

  const amount = values.amount.trim();
  if (!amount) {
    errors.amount = "Enter an amount.";
  } else if (!context.amountPattern.test(amount)) {
    errors.amount =
      context.fractionDigits > 0
        ? `Enter a valid amount with at most ${context.fractionDigits} decimal place${context.fractionDigits === 1 ? "" : "s"}.`
        : "Enter a valid whole-number amount.";
  } else {
    const minorUnits = parseDecimalToMinorUnits(
      amount,
      context.fractionDigits,
    );
    if (minorUnits === null) {
      errors.amount = "Enter a valid amount.";
    } else if (minorUnits <= 0n) {
      errors.amount = "Amount must be greater than 0.";
    } else if (minorUnits > context.maxAmountMinor) {
      errors.amount = "Amount is too large.";
    }
  }

  const description = values.description.trim();
  if (!description) {
    errors.description = "Enter a short description.";
  } else if (description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Keep the description under ${MAX_DESCRIPTION_LENGTH} characters.`;
  }

  if (!values.transactionDate) {
    errors.transactionDate = "Choose a transaction date.";
  } else if (!isValidDateInputValue(values.transactionDate)) {
    errors.transactionDate = "Enter a valid date.";
  }

  return errors;
}

/**
 * Builds the single-create API payload from validated form values. Shared by
 * the dialog and each row of a bulk submission so field names and value
 * formats stay identical. Amount is a JSON number at the API boundary.
 */
export function buildTransactionInput(
  values: TransactionFormValues,
): CreateTransactionInput {
  return {
    description: values.description.trim(),
    amount: Number(values.amount.trim()),
    type: values.type,
    transactionDate: values.transactionDate,
    categoryId: values.categoryId || null,
  };
}
