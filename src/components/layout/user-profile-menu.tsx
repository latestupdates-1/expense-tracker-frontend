"use client";

import { ChevronsUpDown, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { logout } from "@/lib/api/auth";
import type { CurrentUser } from "@/lib/api/types";
import { cn } from "@/lib/utils";

function getInitials(name: string): string {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return initials || "U";
}

interface UserProfileMenuProps {
  user: CurrentUser;
  /** Avatar-only trigger with a side-anchored dropdown in the collapsed rail. */
  collapsed?: boolean;
}

/**
 * Profile trigger with a keyboard-operable account menu.
 * The menu holds the signed-in identity and a single action: Log out.
 */
export function UserProfileMenu({ user, collapsed = false }: UserProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { notify } = useToast();
  const router = useRouter();

  const closeAndReturnFocus = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const focusMenuItem = useCallback((position: "first" | "last" = "first") => {
    const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    if (!items || items.length === 0) return;
    const target = position === "last" ? items[items.length - 1] : items[0];
    target.focus();
  }, []);

  // Move focus into the menu as soon as it opens.
  useEffect(() => {
    if (open) focusMenuItem("first");
  }, [open, focusMenuItem]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
    }
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeAndReturnFocus();
      return;
    }
    if (event.key === "Tab") {
      // Close on tab-out; focus moves naturally to the next control.
      setOpen(false);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      focusMenuItem(event.key === "ArrowDown" ? "first" : "last");
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      focusMenuItem(event.key === "Home" ? "first" : "last");
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setOpen(false);
    setLoggingOut(true);
    try {
      // Clears the HttpOnly `access_token` cookie on the backend.
      await logout();
      router.replace("/login");
      router.refresh();
    } catch {
      setLoggingOut(false);
      triggerRef.current?.focus();
      notify("Couldn't log out", {
        tone: "error",
        description: "Please try again in a moment.",
      });
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={collapsed ? `Account menu for ${user.name}` : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "focus-ring flex items-center rounded-control text-left transition-colors duration-150 hover:bg-subtle-strong",
          collapsed ? "size-11 justify-center" : "w-full gap-3 p-2",
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-strong"
        >
          {getInitials(user.name)}
        </span>
        {collapsed ? null : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink">{user.name}</span>
              <span className="block truncate text-xs text-ink-secondary">{user.email}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-ink-secondary" aria-hidden="true" />
          </>
        )}
      </button>

      {open ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Account menu"
          onKeyDown={handleMenuKeyDown}
          className={cn(
            "absolute z-50 animate-fade-in rounded-xl border border-line bg-surface p-1.5 shadow-popover motion-reduce:animate-none",
            collapsed ? "bottom-0 left-full ml-2 w-60" : "inset-x-0 bottom-full mb-2",
          )}
        >
          <div className="px-2.5 pb-2 pt-1.5">
            <p className="truncate text-sm font-medium text-ink">{user.name}</p>
            <p className="truncate text-xs text-ink-secondary">{user.email}</p>
          </div>
          <div className="my-1 h-px bg-line" aria-hidden="true" />
          <button
            role="menuitem"
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            aria-busy={loggingOut || undefined}
            className="focus-ring flex h-11 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-sm text-ink-secondary transition-colors hover:bg-subtle-strong hover:text-ink disabled:pointer-events-none disabled:opacity-60 sm:h-9"
          >
            {loggingOut ? (
              <Spinner className="size-4 text-ink-secondary" />
            ) : (
              <LogOut className="size-4 text-ink-secondary" aria-hidden="true" />
            )}
            {loggingOut ? "Logging out…" : "Log out"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
