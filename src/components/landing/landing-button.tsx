import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type LandingButtonVariant = "primary" | "secondary" | "text";
export type LandingButtonSize = "sm" | "md";

const BASE_CLASSES =
  "focus-ring inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium transition-colors duration-150 active:translate-y-px";

const VARIANT_CLASSES: Record<LandingButtonVariant, string> = {
  primary:
    "bg-brand-strong text-on-brand hover:bg-brand-strong-hover active:bg-brand-strong-hover",
  secondary: "border border-line bg-surface text-ink hover:bg-subtle",
  text: "text-ink hover:text-brand-strong",
};

const SIZE_CLASSES: Record<LandingButtonSize, string> = {
  sm: "h-10 px-4 text-sm",
  md: "h-12 px-5 text-[15px] sm:px-6 sm:text-base",
};

export function landingButtonClass({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: LandingButtonVariant;
  size?: LandingButtonSize;
  className?: string;
} = {}): string {
  return cn(
    BASE_CLASSES,
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  );
}

interface LandingLinkButtonProps {
  href: string;
  children: ReactNode;
  variant?: LandingButtonVariant;
  size?: LandingButtonSize;
  className?: string;
  withArrow?: boolean;
  onClick?: () => void;
}

/** Link styled as a landing page button. */
export function LandingLinkButton({
  href,
  children,
  variant = "primary",
  size = "md",
  className,
  withArrow = false,
  onClick,
}: LandingLinkButtonProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={landingButtonClass({ variant, size, className })}
    >
      {children}
      {withArrow ? (
        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      ) : null}
    </Link>
  );
}
