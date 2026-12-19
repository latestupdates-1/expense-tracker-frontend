"use client";

import { Plus } from "lucide-react";

import { useShell } from "@/components/layout/shell-context";

import { useDashboard } from "./dashboard-provider";

/**
 * Mobile floating Add Transaction button (below `md`).
 * Hidden while the Add Transaction dialog or the navigation drawer is open.
 */
export function AddTransactionFab() {
  const { openAddTransaction, addTransactionOpen } = useDashboard();
  const { mobileNavOpen } = useShell();

  if (addTransactionOpen || mobileNavOpen) return null;

  return (
    <button
      type="button"
      onClick={openAddTransaction}
      aria-label="Add transaction"
      aria-haspopup="dialog"
      title="Add transaction (N)"
      data-add-transaction-trigger=""
      style={{ bottom: "calc(16px + env(safe-area-inset-bottom))" }}
      className="focus-ring fixed right-4 z-40 flex size-14 items-center justify-center rounded-full bg-brand-strong text-on-brand shadow-popover transition-colors duration-150 hover:bg-brand-strong-hover md:hidden"
    >
      <Plus className="size-6" strokeWidth={2.25} aria-hidden="true" />
    </button>
  );
}
