"use client";

import { CalendarDays } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { formatFullDate } from "@/lib/date";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};

interface TodayLabelProps {
  className?: string;
}

/**
 * Displays today's date in the viewer's local timezone.
 * Rendered after hydration so the server and client never disagree on the date.
 */
export function TodayLabel({ className }: TodayLabelProps) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [label] = useState(() => formatFullDate(new Date()));

  return (
    <p className={cn("flex items-center gap-1.5 text-[13px] text-ink-secondary", className)}>
      <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
      {hydrated ? (
        <span>{label}</span>
      ) : (
        <span aria-hidden="true" className="inline-block h-4 w-44 rounded bg-skeleton/70" />
      )}
    </p>
  );
}
