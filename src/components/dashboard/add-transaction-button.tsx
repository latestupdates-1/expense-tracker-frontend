"use client";

import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { useDashboard } from "./dashboard-provider";

interface AddTransactionButtonProps {
  label?: string;
  className?: string;
}

/** Primary green action that opens the Add Transaction dialog (`N` shortcut). */
export function AddTransactionButton({
  label = "Add Transaction",
  className,
}: AddTransactionButtonProps) {
  const { openAddTransaction, addTransactionOpen } = useDashboard();

  return (
    <Button
      onClick={openAddTransaction}
      aria-haspopup="dialog"
      aria-expanded={addTransactionOpen}
      title="Add transaction (N)"
      data-add-transaction-trigger=""
      className={cn(className)}
    >
      <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
      {label}
    </Button>
  );
}
