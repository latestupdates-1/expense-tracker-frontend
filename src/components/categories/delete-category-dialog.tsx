"use client";

import { Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Category } from "@/lib/api/types";

interface DeleteCategoryDialogProps {
  category: Category;
  deleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Confirmation dialog for deleting a category, built on the shared
 * ConfirmDialog. Explains that linked transactions are kept and become
 * Uncategorized, with a pending state and inline error on failure.
 */
export function DeleteCategoryDialog({
  category,
  deleting,
  error,
  onCancel,
  onConfirm,
}: DeleteCategoryDialogProps) {
  return (
    <ConfirmDialog
      title={`Delete "${category.name}"?`}
      description="Transactions in this category won't be deleted. They'll become Uncategorized."
      icon={Trash2}
      error={error}
      errorTitle="Couldn't delete category"
      pending={deleting}
      pendingLabel="Deleting…"
      confirmLabel="Delete"
      cancelLabel="Cancel"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
