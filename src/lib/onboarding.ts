import type { DateFormat } from "@/lib/api/types";

/** Steps of the first-time setup flow, in order. */
export type OnboardingStep = 1 | 2 | 3;

export const ONBOARDING_STEPS: ReadonlyArray<{ step: OnboardingStep; label: string }> = [
  { step: 1, label: "Financial preferences" },
  { step: 2, label: "Categories" },
  { step: 3, label: "Review and finish" },
];

export const DATE_FORMAT_OPTIONS: ReadonlyArray<{
  value: DateFormat;
  label: string;
  example: string;
}> = [
  { value: "DD_MM_YYYY", label: "DD/MM/YYYY", example: "18/12/2026" },
  { value: "MM_DD_YYYY", label: "MM/DD/YYYY", example: "12/18/2026" },
  { value: "YYYY_MM_DD", label: "YYYY-MM-DD", example: "2026-12-18" },
];

export function getDateFormatOption(value: DateFormat) {
  return (
    DATE_FORMAT_OPTIONS.find((option) => option.value === value) ?? DATE_FORMAT_OPTIONS[0]
  );
}

/** Reads `?step=` from route search params; returns null when absent or invalid. */
export function parseOnboardingStep(
  value: string | string[] | undefined | null,
): OnboardingStep | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "1") return 1;
  if (raw === "2") return 2;
  if (raw === "3") return 3;
  return null;
}

/* -------------------------------------------------------------------------- */
/* Category selection draft                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Category toggles are a UI draft only (never a source of truth for required
 * preferences). They live in `sessionStorage`, scoped to the signed-in user,
 * so a refresh or step change keeps the selection without leaking across
 * accounts. The draft is cleared once onboarding completes.
 */
const DRAFT_KEY_PREFIX = "myfinance:onboarding-draft:";

function draftKey(userId: string): string {
  return `${DRAFT_KEY_PREFIX}${userId}`;
}

export function readCategoryDraft(userId: string): string[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(draftKey(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const categoryIds = (parsed as { categoryIds?: unknown }).categoryIds;
    if (!Array.isArray(categoryIds)) return null;
    return categoryIds.filter((id): id is string => typeof id === "string");
  } catch {
    return null;
  }
}

export function writeCategoryDraft(userId: string, categoryIds: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(draftKey(userId), JSON.stringify({ categoryIds }));
  } catch {
    // Storage can be unavailable (private mode, quota); the in-memory state still works.
  }
}

export function clearCategoryDraft(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(draftKey(userId));
  } catch {
    // Ignore unavailable storage.
  }
}
