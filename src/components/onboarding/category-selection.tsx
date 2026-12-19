"use client";

import { ArrowDownLeft, ArrowUpRight, Check, type LucideIcon } from "lucide-react";

import { CategoryIcon } from "@/components/dashboard/category-icon";
import type { Category, TransactionType } from "@/lib/api/types";
import { cn } from "@/lib/utils";

interface CategorySelectionProps {
  categories: Category[];
  selectedIds: ReadonlySet<string>;
  onToggle: (categoryId: string) => void;
  disabled?: boolean;
}

interface GroupDefinition {
  type: TransactionType;
  title: string;
  emptyLabel: string;
  icon: LucideIcon;
  iconClassName: string;
}

const GROUPS: ReadonlyArray<GroupDefinition> = [
  {
    type: "INCOME",
    title: "Income",
    emptyLabel: "No income categories yet.",
    icon: ArrowDownLeft,
    iconClassName: "bg-brand-soft text-brand-strong",
  },
  {
    type: "EXPENSE",
    title: "Expense",
    emptyLabel: "No expense categories yet.",
    icon: ArrowUpRight,
    iconClassName: "bg-subtle-strong text-ink-secondary",
  },
];

/**
 * Step 2 category picker: separate Income and Expense groups, each rendered
 * as compact toggle rows. Selected rows use a soft green background, green
 * border and a checked indicator (with `aria-pressed`) so selection never
 * relies on colour alone. Nothing is created here — these are the user's real
 * categories, and deselecting one removes it on finish.
 */
export function CategorySelection({
  categories,
  selectedIds,
  onToggle,
  disabled = false,
}: CategorySelectionProps) {
  return (
    <div className="space-y-6">
      {GROUPS.map((group) => {
        const groupCategories = categories.filter((category) => category.type === group.type);
        const selectedCount = groupCategories.filter((category) =>
          selectedIds.has(category.id),
        ).length;
        const headingId = `onboarding-categories-${group.type.toLowerCase()}`;
        const GroupIcon = group.icon;

        return (
          <section key={group.type} aria-labelledby={headingId}>
            <div className="flex items-center justify-between gap-3">
              <h2
                id={headingId}
                className="flex items-center gap-2 text-sm font-semibold text-ink"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-7 items-center justify-center rounded-md",
                    group.iconClassName,
                  )}
                >
                  <GroupIcon className="size-4" />
                </span>
                {group.title}
              </h2>
              <p className="text-xs text-ink-secondary" aria-live="polite">
                {selectedCount} of {groupCategories.length} selected
              </p>
            </div>

            {groupCategories.length === 0 ? (
              <p className="mt-3 rounded-control border border-dashed border-line px-3.5 py-4 text-sm text-ink-secondary">
                {group.emptyLabel}
              </p>
            ) : (
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {groupCategories.map((category) => {
                  const selected = selectedIds.has(category.id);
                  return (
                    <li key={category.id}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onToggle(category.id)}
                        disabled={disabled}
                        className={cn(
                          "focus-ring flex h-11 w-full items-center gap-2.5 rounded-control border px-3 text-left transition-colors duration-150 disabled:pointer-events-none disabled:opacity-60",
                          selected
                            ? "border-brand bg-brand-soft hover:bg-brand-soft/80"
                            : "border-line bg-surface hover:bg-subtle",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-md",
                            selected
                              ? "bg-surface text-brand-strong"
                              : "bg-subtle-strong text-ink-secondary",
                          )}
                        >
                          <CategoryIcon categoryName={category.name} className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                          {category.name}
                        </span>
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
                            selected
                              ? "border-brand-strong bg-brand-strong text-on-brand"
                              : "border-line-strong bg-surface text-transparent",
                          )}
                        >
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
