"use client";

import { Trash2 } from "lucide-react";

import { useCurrency } from "@/components/layout/currency-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Transaction } from "@/lib/api/types";
import { formatTransactionDate } from "@/lib/date";
import { cn } from "@/lib/utils";

interface DeleteTransactionDialogProps {
  transaction: Transaction;
  deleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Confirmation dialog for deleting a transaction: compact summary of the
 * description, signed amount and date, a destructive Delete button with a
 * pending spinner, and an inline error when the request fails.
 */
export function DeleteTransactionDialog({
  transaction,
  deleting,
  error,
  onCancel,
  onConfirm,
}: DeleteTransactionDialogProps) {
  const currency = useCurrency();
  const amountLabel = currency.formatSignedAmount(
    transaction.amount,
    transaction.type,
  );
  const isIncome = transaction.type === "INCOME";

  return (
    <ConfirmDialog
      title="Delete this transaction?"
      description="This can't be undone."
      icon={Trash2}
      error={error}
      errorTitle="Couldn't delete transaction"
      pending={deleting}
      pendingLabel="Deleting…"
      confirmLabel="Delete"
      cancelLabel="Cancel"
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      <div className="rounded-control border border-line bg-subtle px-3.5 py-3">
        <div className="flex items-start justify-between gap-3">
          <p
            title={transaction.description}
            className="min-w-0 break-words text-sm font-medium text-ink"
          >
            {transaction.description}
          </p>
          <p
            title={amountLabel}
            className={cn(
              "shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums",
              isIncome ? "text-income-strong" : "text-expense-strong",
            )}
          >
            {amountLabel}
          </p>
        </div>
        <p className="mt-1 text-[13px] tabular-nums text-ink-secondary">
          {formatTransactionDate(transaction.transactionDate)}
        </p>
      </div>
    </ConfirmDialog>
  );
}
