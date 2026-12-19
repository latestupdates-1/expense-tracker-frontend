import { cardClassName } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function LoadingAnnouncement({ label }: { label: string }) {
  return (
    <span role="status" className="sr-only">
      {label}
    </span>
  );
}

/** Balance card placeholder — mirrors the compact card's paddings and slots. */
export function BalanceCardSkeleton() {
  return (
    <div className={cn(cardClassName, "p-5 sm:p-6")}>
      <LoadingAnnouncement label="Loading balance" />
      <div aria-hidden="true">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="size-10 shrink-0 rounded-full" />
        </div>
        <Skeleton className="mt-4 h-9 w-64 max-w-[70%]" />
        <Skeleton className="mt-3 h-3.5 w-full max-w-md" />
      </div>
    </div>
  );
}

/** Compact monthly income / expenses card placeholder. */
export function MonthlySummaryCardSkeleton() {
  return (
    <div className={cn(cardClassName, "p-5 sm:p-6")} aria-hidden="true">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-16" />
        </div>
        <Skeleton className="size-9 shrink-0 rounded-full" />
      </div>
      <Skeleton className="mt-4 h-8 w-36 max-w-[70%]" />
    </div>
  );
}

/** Balance card plus the two monthly summary cards. */
export function SummarySectionSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <BalanceCardSkeleton />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MonthlySummaryCardSkeleton />
        <MonthlySummaryCardSkeleton />
      </div>
    </div>
  );
}

const SKELETON_BARS = [58, 44, 52, 36, 62, 40, 70, 42, 56, 38, 60, 48];
const SKELETON_EXPENSES = [34, 26, 30, 22, 36, 28, 40, 24, 32, 22, 30, 26];

interface ChartPlotSkeletonProps {
  /** Number of month bar groups to draw (defaults to 12). */
  months?: number;
}

/**
 * Chart body placeholder: legend row, plot area and month labels sized to match
 * the real chart exactly so swapping in data never shifts the layout.
 */
export function ChartPlotSkeleton({ months = 12 }: ChartPlotSkeletonProps) {
  const count = Math.max(1, Math.min(12, months));

  return (
    <div aria-hidden="true">
      <div className="flex items-center gap-4">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-20" />
      </div>
      <div className="mt-4 flex h-52 items-end pl-10 pr-1 md:h-64 sm:pl-12">
        <div className="flex h-full min-w-0 flex-1 items-end justify-center gap-[3px] md:gap-1">
          {Array.from({ length: count }, (_, index) => (
            <div key={index} className="flex h-full min-w-0 flex-1 items-end justify-center gap-[3px] md:gap-1">
              <Skeleton
                className="min-w-0 flex-1 max-w-2.5 rounded-b-none md:max-w-3.5"
                style={{ height: `${SKELETON_BARS[index % SKELETON_BARS.length]}%` }}
              />
              <Skeleton
                className="min-w-0 flex-1 max-w-2.5 rounded-b-none md:max-w-3.5"
                style={{ height: `${SKELETON_EXPENSES[index % SKELETON_EXPENSES.length]}%` }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2.5 flex pl-10 pr-1 sm:pl-12">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="flex min-w-0 flex-1 justify-center">
            <Skeleton className="h-2.5 w-6" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Full monthly activity card placeholder (used by the route-level skeleton). */
export function ChartCardSkeleton() {
  return (
    <div className={cn(cardClassName, "p-5 sm:p-6")}>
      <LoadingAnnouncement label="Loading monthly activity" />
      <div aria-hidden="true">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-4 w-28" />
          </div>
          <Skeleton className="h-11 w-24 rounded-input sm:h-9" />
        </div>
        <div className="mt-5">
          <ChartPlotSkeleton />
        </div>
      </div>
    </div>
  );
}

/** Five skeleton rows shaped like real transaction rows. */
export function TransactionRowsSkeleton() {
  return (
    <ul aria-hidden="true" className="divide-y divide-line border-t border-line">
      {Array.from({ length: 5 }, (_, index) => (
        <li key={index} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="hidden size-10 shrink-0 rounded-full md:block" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-5 w-2/5 min-w-24" />
              <Skeleton className="h-5 w-20 shrink-0" />
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-3">
              <Skeleton className="h-4 w-1/3 min-w-20" />
              <Skeleton className="h-4 w-12 shrink-0" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Recent transactions list placeholder. */
export function RecentTransactionsSkeleton() {
  return (
    <div className={cn(cardClassName, "overflow-hidden")}>
      <LoadingAnnouncement label="Loading recent transactions" />
      <div aria-hidden="true">
        <div className="flex items-start justify-between gap-3 px-4 pb-4 pt-5 sm:px-6 sm:pt-6">
          <div className="space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-48" />
          </div>
          <Skeleton className="h-9 w-16" />
        </div>
        <TransactionRowsSkeleton />
      </div>
    </div>
  );
}

/** Route-level loading skeleton used by `loading.tsx`. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64 max-w-full" />
          <Skeleton className="h-3.5 w-52 max-w-full" />
        </div>
        <Skeleton className="hidden h-10 w-40 rounded-control sm:block" />
      </div>
      <SummarySectionSkeleton />
      <ChartCardSkeleton />
      <RecentTransactionsSkeleton />
    </div>
  );
}
