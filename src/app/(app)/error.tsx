"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cardClassName } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Error boundary for the application routes, with a retry action. */
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className={cn(cardClassName, "flex flex-col items-center px-6 py-16 text-center")}>
      <span
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full bg-expense-soft text-expense"
      >
        <TriangleAlert className="size-5" />
      </span>
      <h1 className="mt-4 text-lg font-semibold text-ink">Something went wrong</h1>
      <p className="mt-1 max-w-sm text-sm text-ink-secondary">
        We couldn&apos;t load this page. Please try again in a moment.
      </p>
      <Button onClick={() => reset()} className="mt-6">
        <RotateCcw className="size-4" aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}
