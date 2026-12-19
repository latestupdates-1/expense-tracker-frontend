import { TrendingUp } from "lucide-react";

import { BrandLogo } from "@/components/layout/brand-logo";
import { cn } from "@/lib/utils";

interface VisualBarProps {
  label: string;
  width: string;
  tone: "brand" | "neutral" | "soft";
}

const BAR_TONES: Record<VisualBarProps["tone"], string> = {
  brand: "bg-brand",
  neutral: "bg-ink-muted",
  soft: "bg-brand/40",
};

function VisualBar({ label, width, tone }: VisualBarProps) {
  return (
    <div>
      <p className="text-xs font-medium text-ink-secondary">{label}</p>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-subtle-strong">
        <div
          className={cn("h-full rounded-full", BAR_TONES[tone])}
          style={{ width }}
        />
      </div>
    </div>
  );
}

/**
 * One restrained, currency-neutral financial visual: a small card with three
 * horizontal bars. Purely decorative, so it is hidden from assistive tech.
 */
function BrandVisual({ className }: { className?: string }) {
  return (
    <figure
      aria-hidden="true"
      className={cn(
        "w-full max-w-[340px] rounded-card border border-line bg-surface p-5 shadow-card",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium text-ink">Monthly overview</p>
          <p className="mt-0.5 text-xs text-ink-secondary">Income vs. spending</p>
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong">
          <TrendingUp className="size-4" />
        </span>
      </div>
      <div className="mt-5 space-y-3.5">
        <VisualBar label="Income" width="78%" tone="brand" />
        <VisualBar label="Spending" width="52%" tone="neutral" />
        <VisualBar label="Left over" width="26%" tone="soft" />
      </div>
    </figure>
  );
}

/**
 * Left brand panel of the split-screen auth layout (tablet and up).
 * On tablet it narrows and drops the visual; from `lg` up it takes ~45% width.
 */
export function AuthBrandPanel() {
  return (
    <aside className="hidden flex-col border-r border-line bg-subtle px-8 py-8 md:flex lg:px-12 lg:py-12 xl:px-16">
      <BrandLogo />
      <div className="flex flex-1 flex-col justify-center py-10">
        <h2 className="max-w-[13ch] text-[28px] font-semibold leading-[1.15] tracking-tight text-ink lg:text-[32px] xl:text-[34px]">
          Take control of your finances.
        </h2>
        <p className="mt-4 max-w-[40ch] text-sm leading-relaxed text-ink-secondary lg:text-[15px]">
          A simpler way to understand your money, track your spending, and make more
          informed financial decisions.
        </p>
        <BrandVisual className="mt-8 hidden lg:block xl:mt-10" />
      </div>
    </aside>
  );
}
