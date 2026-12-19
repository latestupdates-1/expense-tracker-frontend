import { ChartPlotSkeleton } from "@/components/dashboard/dashboard-skeletons";
import { cardClassName } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Three yearly KPI placeholders. Below `md` they mirror the stacked single-line
 * rows (label left, amount right); from `md` up they mirror the tiles.
 */
export function YearlyStatsSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="flex min-w-0 items-center justify-between gap-3 rounded-control border border-line bg-subtle px-3.5 py-3 md:block md:p-3.5"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Skeleton className="size-7 shrink-0 rounded-full" />
            <Skeleton className="h-3.5 w-20" />
          </div>
          <Skeleton className="h-5 w-24 shrink-0 md:mt-3 md:h-6 md:w-28 md:max-w-[80%]" />
        </div>
      ))}
    </div>
  );
}

/** Slim three-stat insights strip placeholder (mirrors the real grid). */
export function YearlyInsightsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-3 md:block md:px-4 md:py-0.5 md:first:pl-0 md:last:pr-0"
        >
          <Skeleton className="h-3 w-36 max-w-[65%] md:w-3/4 md:max-w-none" />
          <Skeleton className="h-3.5 w-14 shrink-0 md:mt-1.5" />
        </div>
      ))}
    </div>
  );
}

/** Collapsible monthly breakdown toggle placeholder. */
export function MonthlyBreakdownToggleSkeleton() {
  return (
    <div aria-hidden="true" className="mt-4 border-t border-line pt-3">
      <Skeleton className="h-4 w-48" />
    </div>
  );
}

/**
 * Spending-by-category placeholder mirroring the donut + list layout: a ring
 * placeholder beside five category rows from `md` up (stacked below `md`).
 */
export function CategorySpendingRowsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="border-t border-line px-4 py-4 md:px-6 md:py-5"
    >
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_minmax(0,1fr)] md:items-center md:gap-8">
        <div className="mx-auto flex size-[180px] shrink-0 items-center justify-center md:mx-0 md:size-[220px]">
          <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            className="block size-full animate-pulse motion-reduce:animate-none"
          >
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke="var(--color-skeleton)"
              strokeOpacity="0.7"
              strokeWidth="30"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <ul className="min-w-0 divide-y divide-line">
          {Array.from({ length: 5 }, (_, index) => (
            <li key={index} className="-mx-2 px-2 py-3.5">
              <div className="flex items-center gap-3">
                <Skeleton className="size-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Skeleton className="size-2.5 shrink-0 rounded-full" />
                      <Skeleton className="h-4 w-1/3 min-w-20" />
                    </div>
                    <Skeleton className="h-4 w-20 shrink-0" />
                  </div>
                  <div className="mt-2.5 flex items-center gap-3">
                    <Skeleton className="h-1.5 min-w-0 flex-1 rounded-full" />
                    <Skeleton className="h-3.5 w-9 shrink-0" />
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Suspense fallback shown while URL search params resolve. */
export function ReportsPageSkeleton() {
  return (
    <div className="space-y-6">
      <span role="status" className="sr-only">
        Loading reports
      </span>
      <div aria-hidden="true" className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>

        <div className={cn(cardClassName, "p-4 md:p-6")}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-4 w-56 max-w-full" />
            </div>
            <Skeleton className="h-11 w-24 shrink-0 rounded-input sm:h-9" />
          </div>
          <div className="mt-4">
            <YearlyStatsSkeleton />
            <YearlyInsightsSkeleton />
            <div className="mt-4">
              <ChartPlotSkeleton />
            </div>
            <MonthlyBreakdownToggleSkeleton />
          </div>
        </div>

        <div className={cardClassName}>
          <div className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between md:gap-4 md:p-6">
            <div className="space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="h-11 w-full shrink-0 rounded-input md:h-10 md:w-44" />
          </div>
          <CategorySpendingRowsSkeleton />
        </div>
      </div>
    </div>
  );
}
