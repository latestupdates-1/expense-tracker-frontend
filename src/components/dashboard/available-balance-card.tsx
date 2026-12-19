"use client";

import { TrendingDown, Wallet } from "lucide-react";

import { useCurrency } from "@/components/layout/currency-provider";
import { cardClassName } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface AvailableBalanceCardProps {
  /** All-time balance as a two-decimal string. May be negative. */
  balance: string;
}

/**
 * Prominent all-time balance overview.
 * Positive balances stay navy, negative balances turn expense red and add an
 * explanatory line; zero is treated like a normal balance. The wallet chip is
 * always green-tinted so colour is never the only carrier of meaning.
 */
export function AvailableBalanceCard({ balance }: AvailableBalanceCardProps) {
  const currency = useCurrency();
  const negative = currency.isNegativeAmount(balance);
  const formattedBalance = currency.formatCurrency(balance);

  return (
    <section
      aria-labelledby="available-balance-label"
      className={cn(cardClassName, "p-5 sm:p-6")}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="available-balance-label"
            className="text-[13px] font-medium text-ink-secondary sm:text-sm"
          >
            Available Balance
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">All-time balance</p>
        </div>
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong"
        >
          <Wallet className="size-5" strokeWidth={2} />
        </span>
      </div>

      <p
        title={formattedBalance}
        className={cn(
          "mt-4 min-w-0 truncate text-[clamp(1.375rem,4vw_+_0.75rem,2.25rem)] font-semibold leading-tight tracking-tight tabular-nums",
          negative ? "text-expense" : "text-ink",
        )}
      >
        {formattedBalance}
      </p>

      <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-ink-secondary">
        Total income minus total expenses across all of your transactions.
      </p>

      {negative ? (
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-expense-strong">
          <TrendingDown className="size-4 shrink-0" aria-hidden="true" />
          Your expenses exceed your income.
        </p>
      ) : null}
    </section>
  );
}
