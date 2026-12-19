"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import type { CurrentUser } from "@/lib/api/types";
import { cn } from "@/lib/utils";

import { BrandMark } from "./brand-mark";
import { SidebarNav } from "./sidebar-nav";
import { UserProfileMenu } from "./user-profile-menu";

interface AppSidebarProps {
  user: CurrentUser;
  collapsed: boolean;
  onToggle: () => void;
}

/**
 * Fixed sidebar shown from `md` up: brand, collapse toggle, primary navigation
 * and the profile menu. Collapses to a 72px icon rail on desktop. On tablet an
 * expanded sidebar overlays the page content instead of pushing it.
 *
 * Width comes from `--sidebar-width` (set from `html[data-sidebar]` before
 * first paint); the 200ms width transition is disabled automatically under
 * `prefers-reduced-motion`.
 */
export function AppSidebar({ user, collapsed, onToggle }: AppSidebarProps) {
  return (
    <aside
      data-sidebar-root=""
      data-collapsed={collapsed ? "true" : "false"}
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar-width)] flex-col border-r border-line bg-surface transition-[width] duration-200 ease-out md:flex",
        !collapsed && "max-lg:shadow-popover",
      )}
    >
      {collapsed ? (
        <div className="flex shrink-0 flex-col items-center gap-1 pb-2 pt-3">
          <BrandMark collapsed />
          <SidebarToggle collapsed onToggle={onToggle} />
        </div>
      ) : (
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 overflow-hidden pl-4 pr-3">
          <BrandMark />
          <SidebarToggle collapsed={false} onToggle={onToggle} />
        </div>
      )}

      <div className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-4">
        <SidebarNav collapsed={collapsed} />
      </div>

      <div
        className={cn(
          "shrink-0 border-t border-line",
          collapsed ? "flex justify-center p-2.5" : "p-3",
        )}
      >
        <UserProfileMenu user={user} collapsed={collapsed} />
      </div>
    </aside>
  );
}

function SidebarToggle({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-expanded={!collapsed}
      title={`${label} ([)`}
      className="focus-ring flex size-10 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink"
    >
      {collapsed ? (
        <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
      ) : (
        <PanelLeftClose className="size-[18px]" aria-hidden="true" />
      )}
    </button>
  );
}
