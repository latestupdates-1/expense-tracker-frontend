"use client";

import { ArrowRight, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { cardClassName } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

import { AddTransactionButton } from "./add-transaction-button";
import { useDashboard } from "./dashboard-provider";
import { RecentTransactionsSkeleton } from "./dashboard-skeletons";
import { SectionError } from "./section-error";
import { TransactionRow } from "./transaction-row";

const RECENT_LIMIT = 5;

function RecentTransactionsHeader() {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pb-4 pt-5 sm:px-6 sm:pt-6">
      <div className="min-w-0">
        <h2
          id="recent-transactions-title"
          className="text-base font-semibold text-ink sm:text-[17px]"
        >
          Recent Transactions
        </h2>
        <p className="mt-0.5 text-[13px] text-ink-secondary">Your latest financial activity.</p>
      </div>
      <Link
        href="/transactions"
        className="focus-ring inline-flex h-11 shrink-0 items-center gap-1 rounded-control px-2.5 text-[13px] font-medium text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink sm:h-9"
      >
        View all
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

/**
 * Latest transactions section with its own loading, error and empty states.
 * Includes transactions added during this session, newest first, even while
 * the refetch triggered by adding one is still in flight.
 */
export function RecentTransactions() {
  const {
    recentTransactions,
    recentLoading,
    recentError,
    retryRecent,
    addedTransactions,
  } = useDashboard();

  const transactions = useMemo(() => {
    const seen = new Set<string>();
    return [...addedTransactions, ...recentTransactions]
      .filter((transaction) => {
        if (seen.has(transaction.id)) return false;
        seen.add(transaction.id);
        return true;
      })
      .slice(0, RECENT_LIMIT);
  }, [addedTransactions, recentTransactions]);

  if (recentError) {
    return (
      <section
        aria-labelledby="recent-transactions-title"
        className={cn(cardClassName, "overflow-hidden")}
      >
        <RecentTransactionsHeader />
        <div className="border-t border-line px-4 py-5 sm:px-6">
          <SectionError
            title="Couldn't load recent transactions"
            message={recentError}
            onRetry={retryRecent}
          />
        </div>
      </section>
    );
  }

  if (recentLoading && recentTransactions.length === 0 && addedTransactions.length === 0) {
    return <RecentTransactionsSkeleton />;
  }

  if (transactions.length === 0) {
    return (
      <EmptyState
        icon={ReceiptText}
        title="No transactions yet."
        description="Record your first income or expense and it will show up here."
        action={<AddTransactionButton />}
      />
    );
  }

  return (
    <section
      aria-labelledby="recent-transactions-title"
      className={cn(cardClassName, "overflow-hidden")}
    >
      <RecentTransactionsHeader />
      <ul className="divide-y divide-line border-t border-line">
        {transactions.map((transaction) => (
          <TransactionRow key={transaction.id} transaction={transaction} />
        ))}
      </ul>
    </section>
  );
}
