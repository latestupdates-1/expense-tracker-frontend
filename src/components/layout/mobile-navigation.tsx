"use client";

import { Menu, X } from "lucide-react";
import { useCallback, useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";

import type { CurrentUser } from "@/lib/api/types";

import { BrandMark } from "./brand-mark";
import { SidebarNav } from "./sidebar-nav";
import { UserProfileMenu } from "./user-profile-menu";

interface MobileNavigationProps {
  user: CurrentUser;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Compact top bar and slide-in navigation drawer below `md`.
 * Controlled by the app shell so other chrome (the FAB) can react to it.
 */
export function MobileNavigation({ user, open, onOpen, onClose }: MobileNavigationProps) {
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  const closeAndRestoreFocus = useCallback(() => {
    onClose();
    // The drawer unmounts on the next render; return focus once it has.
    window.requestAnimationFrame(() => menuButtonRef.current?.focus());
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        window.requestAnimationFrame(() => menuButtonRef.current?.focus());
        return;
      }

      if (event.key !== "Tab") return;
      const drawer = drawerRef.current;
      if (!drawer) return;
      const focusable = Array.from(drawer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey && (activeElement === first || !drawer.contains(activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  function handleDrawerKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    // Escape is handled by the document listener above; this keeps React's
    // synthetic events from doing anything unexpected inside the drawer.
    if (event.key === "Escape") {
      event.stopPropagation();
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-1.5 border-b border-line bg-surface/95 px-3 backdrop-blur-sm md:hidden">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={onOpen}
          aria-label="Open navigation menu"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          className="focus-ring flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <BrandMark />
      </header>

      {open ? (
        <div
          id="mobile-navigation"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
          className="fixed inset-0 z-50 md:hidden"
        >
          <div
            aria-hidden="true"
            onClick={closeAndRestoreFocus}
            className="absolute inset-0 animate-fade-in bg-overlay motion-reduce:animate-none"
          />
          <div
            ref={drawerRef}
            onKeyDown={handleDrawerKeyDown}
            className="absolute inset-y-0 left-0 flex w-[min(18rem,calc(100vw-3rem))] animate-drawer-in flex-col border-r border-line bg-surface shadow-popover motion-reduce:animate-none"
          >
            <div className="flex h-16 shrink-0 items-center justify-between pl-5 pr-2">
              <BrandMark onNavigate={closeAndRestoreFocus} />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeAndRestoreFocus}
                aria-label="Close navigation menu"
                className="focus-ring flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <SidebarNav onNavigate={closeAndRestoreFocus} />
            </div>
            <div className="shrink-0 border-t border-line p-3">
              <UserProfileMenu user={user} />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
