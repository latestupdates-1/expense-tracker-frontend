import { Wallet } from "lucide-react";

import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  /** Icon-only presentation (the product name stays available to screen readers). */
  showName?: boolean;
}

/** Presentational My Finance logo and name, shared by app and auth surfaces. */
export function BrandLogo({ className, showName = true }: BrandLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand text-on-brand shadow-card"
      >
        <Wallet className="size-[18px]" strokeWidth={2.25} />
      </span>
      <span
        className={cn(
          "text-[15px] font-semibold tracking-tight whitespace-nowrap text-ink",
          !showName && "sr-only",
        )}
      >
        My Finance
      </span>
    </span>
  );
}
