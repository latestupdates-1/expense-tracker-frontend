import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** Placeholder block used while a dashboard section is loading. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-md bg-skeleton/70 motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}
