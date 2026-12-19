import { Wallet } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

interface BrandMarkProps {
  className?: string;
  /** Icon-only presentation used by the collapsed sidebar rail. */
  collapsed?: boolean;
  onNavigate?: () => void;
}

/** Application logo and name, linking back to the dashboard. */
export function BrandMark({ className, collapsed = false, onNavigate }: BrandMarkProps) {
  return (
    <Link
      href="/dashboard"
      onClick={onNavigate}
      aria-label={collapsed ? "My Finance dashboard" : undefined}
      className={cn(
        "focus-ring inline-flex items-center gap-2.5 rounded-control",
        collapsed && "justify-center",
        className,
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand text-on-brand shadow-card">
        <Wallet className="size-[18px]" strokeWidth={2.25} aria-hidden="true" />
      </span>
      <span
        className={cn(
          "text-[15px] font-semibold tracking-tight whitespace-nowrap text-ink",
          collapsed && "sr-only",
        )}
      >
        My Finance
      </span>
    </Link>
  );
}
