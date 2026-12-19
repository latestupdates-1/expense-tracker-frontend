import { Pencil } from "lucide-react";
import type { ReactNode } from "react";

import { Flag } from "@/components/ui/flag";
import type { DateFormat } from "@/lib/api/types";
import { formatCurrencyLabel, type CurrencyOption } from "@/lib/currencies";
import { getDateFormatOption } from "@/lib/onboarding";

interface OnboardingReviewProps {
  currency: CurrencyOption | null;
  regionCode: string | null;
  regionName: string | null;
  dateFormat: DateFormat;
  selectedIncomeCount: number;
  selectedExpenseCount: number;
  onEditPreferences: () => void;
  onEditCategories: () => void;
  disabled?: boolean;
}

function ReviewSection({
  title,
  editLabel,
  onEdit,
  disabled,
  children,
}: {
  title: string;
  editLabel: string;
  onEdit: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        <button
          type="button"
          onClick={onEdit}
          disabled={disabled}
          aria-label={editLabel}
          className="focus-ring inline-flex h-11 shrink-0 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-medium text-brand-strong transition-colors duration-150 hover:bg-brand-soft disabled:pointer-events-none disabled:opacity-50 sm:h-9"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          Edit
        </button>
      </div>
      <dl className="mt-2 divide-y divide-line rounded-control border border-line bg-surface">
        {children}
      </dl>
    </section>
  );
}

function ReviewRow({
  label,
  value,
  hint,
  flagCode,
}: {
  label: string;
  value: string;
  hint?: string;
  flagCode?: string | null;
}) {
  return (
    <div className="flex flex-col gap-0.5 px-3.5 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <dt className="shrink-0 text-[13px] text-ink-secondary">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium text-ink sm:text-right">
        <span className="inline-flex items-center gap-2">
          {flagCode ? (
            <span
              aria-hidden="true"
              className="flex h-[15px] w-5 shrink-0 items-center justify-center overflow-hidden rounded-[3px] border border-line bg-subtle"
            >
              <Flag code={flagCode} />
            </span>
          ) : null}
          <span>{value}</span>
        </span>
        {hint ? (
          <span className="block text-xs font-normal text-ink-secondary">{hint}</span>
        ) : null}
      </dd>
    </div>
  );
}

/** Step 3 compact summary with per-section Edit actions. */
export function OnboardingReview({
  currency,
  regionCode,
  regionName,
  dateFormat,
  selectedIncomeCount,
  selectedExpenseCount,
  onEditPreferences,
  onEditCategories,
  disabled = false,
}: OnboardingReviewProps) {
  const dateFormatOption = getDateFormatOption(dateFormat);

  return (
    <div className="space-y-6">
      <ReviewSection
        title="Financial preferences"
        editLabel="Edit financial preferences"
        onEdit={onEditPreferences}
        disabled={disabled}
      >
        <ReviewRow
          label="Primary currency"
          value={currency ? formatCurrencyLabel(currency) : "Not selected"}
          flagCode={currency?.flagCode ?? null}
        />
        <ReviewRow
          label="Country or region"
          value={regionName ?? "Not specified"}
          flagCode={regionName ? regionCode : null}
        />
        <ReviewRow
          label="Date format"
          value={dateFormatOption.label}
          hint={`Example: ${dateFormatOption.example}`}
        />
      </ReviewSection>

      <ReviewSection
        title="Categories"
        editLabel="Edit categories"
        onEdit={onEditCategories}
        disabled={disabled}
      >
        <ReviewRow
          label="Income categories"
          value={`${selectedIncomeCount} selected`}
          hint={`${selectedIncomeCount === 1 ? "1 income category" : `${selectedIncomeCount} income categories`} kept`}
        />
        <ReviewRow
          label="Expense categories"
          value={`${selectedExpenseCount} selected`}
          hint={`${selectedExpenseCount === 1 ? "1 expense category" : `${selectedExpenseCount} expense categories`} kept`}
        />
      </ReviewSection>
    </div>
  );
}
