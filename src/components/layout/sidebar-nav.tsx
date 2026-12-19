"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type FocusEvent, type MouseEvent } from "react";

import { isNavigationItemActive, navigationItems } from "@/lib/navigation";
import { cn } from "@/lib/utils";

interface SidebarNavProps {
  /** Icon-only rail with hover/focus tooltips. */
  collapsed?: boolean;
  /** Called after a navigation item is activated (used to close the mobile drawer). */
  onNavigate?: () => void;
}

interface TooltipState {
  label: string;
  top: number;
  left: number;
}

/** Primary application navigation shared by the sidebar and the mobile drawer. */
export function SidebarNav({ collapsed = false, onNavigate }: SidebarNavProps) {
  const pathname = usePathname();
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  // A fixed-position tooltip would drift if the page scrolls or resizes.
  useEffect(() => {
    if (!tooltip) return;
    const clear = () => setTooltip(null);
    window.addEventListener("scroll", clear, true);
    window.addEventListener("resize", clear);
    return () => {
      window.removeEventListener("scroll", clear, true);
      window.removeEventListener("resize", clear);
    };
  }, [tooltip]);

  function showTooltip(label: string, target: HTMLElement) {
    if (!collapsed) return;
    const rect = target.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  }

  function handleMouseEnter(label: string, event: MouseEvent<HTMLElement>) {
    showTooltip(label, event.currentTarget);
  }

  function handleMouseLeave() {
    setTooltip(null);
  }

  function handleFocus(label: string, event: FocusEvent<HTMLElement>) {
    showTooltip(label, event.currentTarget);
  }

  function handleBlur() {
    setTooltip(null);
  }

  return (
    <nav aria-label="Primary">
      <ul className="flex flex-col gap-1">
        {navigationItems.map((item) => {
          const active = isNavigationItemActive(pathname, item.href);
          const Icon = item.icon;

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                aria-label={collapsed ? item.label : undefined}
                onMouseEnter={(event) => handleMouseEnter(item.label, event)}
                onMouseLeave={handleMouseLeave}
                onFocus={(event) => handleFocus(item.label, event)}
                onBlur={handleBlur}
                className={cn(
                  "focus-ring group flex h-10 items-center rounded-control text-sm font-medium transition-colors duration-150",
                  collapsed ? "justify-center px-0" : "gap-3 px-3",
                  active
                    ? "bg-brand-soft text-brand-strong"
                    : "text-ink-secondary hover:bg-subtle-strong hover:text-ink",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "size-[18px] shrink-0 transition-colors",
                    active ? "text-brand-strong" : "text-ink-secondary group-hover:text-ink",
                  )}
                />
                <span className={cn("truncate", collapsed && "sr-only")}>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      {tooltip ? (
        <div
          role="tooltip"
          style={{ top: tooltip.top, left: tooltip.left }}
          className="pointer-events-none fixed z-[70] -translate-y-1/2 animate-fade-in whitespace-nowrap rounded-md bg-tooltip px-2 py-1 text-xs font-medium text-on-tooltip shadow-popover motion-reduce:animate-none"
        >
          {tooltip.label}
        </div>
      ) : null}
    </nav>
  );
}
