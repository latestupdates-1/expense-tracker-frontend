import { AddTransactionButton } from "./add-transaction-button";
import { TodayLabel } from "./today-label";

/**
 * Page title, supporting copy, today's date and the desktop primary action.
 * On mobile the header action is replaced by the floating action button.
 */
export function DashboardHeader() {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px] sm:leading-8">
          Dashboard
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Here&apos;s an overview of your finances.
        </p>
        <TodayLabel className="mt-2.5" />
      </div>
      <AddTransactionButton className="hidden md:inline-flex" />
    </header>
  );
}
