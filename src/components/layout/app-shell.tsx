"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { ToastProvider } from "@/components/ui/toast-provider";
import type { CurrentUser } from "@/lib/api/types";
import {
  getSidebarCollapsedSnapshot,
  getSidebarServerSnapshot,
  subscribeSidebar,
  toggleSidebar,
} from "@/lib/sidebar";
import { isAnyDialogOpen, isEditableTarget } from "@/lib/utils";

import { AppSidebar } from "./app-sidebar";
import { CurrencyProvider } from "./currency-provider";
import { MobileNavigation } from "./mobile-navigation";
import { ShellContext } from "./shell-context";

const DESKTOP_QUERY = "(min-width: 768px)";

interface AppShellProps {
  user: CurrentUser;
  /** The signed-in user's saved currency code; drives all money formatting. */
  currency: string | null;
  children: ReactNode;
}

/**
 * Application shell: collapsible sidebar on tablet/desktop (`md+`) and a
 * compact top bar with a slide-in drawer below `md`.
 *
 * Sidebar state:
 *   - A saved preference in localStorage always wins.
 *   - With no saved preference, desktop starts expanded and tablet starts
 *     collapsed. On tablet an expanded sidebar overlays the content.
 *   - `[` toggles the sidebar on `md+` (ignored while typing or in a dialog).
 *
 * The root layout's inline script sets the initial geometry before first paint;
 * `AppSidebar` width and the content offset come from CSS variables driven by
 * `html[data-sidebar]`, so no expanded→collapsed correction is ever painted.
 */
export function AppShell({ user, currency, children }: AppShellProps) {
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarCollapsedSnapshot,
    getSidebarServerSnapshot,
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Reveal the sidebar's inner content once React has hydrated with the
  // matching collapsed state (geometry was already correct before paint).
  useEffect(() => {
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        delete document.documentElement.dataset.sidebarPending;
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, []);

  // `[` keyboard shortcut (desktop/tablet only, never while typing or in a dialog).
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "[") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (!window.matchMedia(DESKTOP_QUERY).matches) return;
      if (isEditableTarget(event.target)) return;
      if (isAnyDialogOpen()) return;

      event.preventDefault();
      toggleSidebar();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const shellValue = useMemo(() => ({ mobileNavOpen }), [mobileNavOpen]);

  const openMobileNav = useCallback(() => setMobileNavOpen(true), []);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);

  return (
    <ShellContext.Provider value={shellValue}>
      <CurrencyProvider currency={currency}>
        <ToastProvider>
          <div className="min-h-dvh">
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink focus:shadow-popover focus:outline-2 focus:outline-brand focus:outline-offset-2"
            >
              Skip to main content
            </a>

            <AppSidebar user={user} collapsed={collapsed} onToggle={toggleSidebar} />
            <MobileNavigation
              user={user}
              open={mobileNavOpen}
              onOpen={openMobileNav}
              onClose={closeMobileNav}
            />

            {/*
             * Content offset (CSS variables from globals.css):
             *   <768px  no sidebar → no padding
             *   768px+  collapsed rail always reserves 72px
             *   ≥1024px expanded sidebar pushes content to 240px
             * On tablet (768–1023px) an expanded sidebar overlays the content.
             */}
            <div className="min-h-dvh md:pl-[var(--content-offset)] md:transition-[padding] md:duration-200 md:ease-out">
              <main
                id="main-content"
                tabIndex={-1}
                className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 focus:outline-none sm:px-6 md:pb-6 lg:px-8 lg:py-8"
              >
                {children}
              </main>
            </div>
          </div>
        </ToastProvider>
      </CurrencyProvider>
    </ShellContext.Provider>
  );
}
