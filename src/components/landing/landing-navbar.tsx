"use client";

import { ArrowRight, Menu, Wallet, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";

import { LANDING_NAV_ITEMS } from "@/lib/landing-content";
import { cn } from "@/lib/utils";

import { landingButtonClass } from "./landing-button";
import { useLandingSession } from "./landing-session";

const SECTION_IDS = LANDING_NAV_ITEMS.map((item) => item.id);

/**
 * Sticky public navbar: border on scroll, smooth anchor links with active
 * section highlight, and a mobile dropdown menu below 768px.
 */
export function LandingNavbar() {
  const signedIn = useLandingSession();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Show the bottom border only after scrolling past 8px.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Highlight the anchor of the section currently in view.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;

    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const next = SECTION_IDS.find((id) => visible.has(id)) ?? null;
        setActiveSection(next);
      },
      { rootMargin: "-64px 0px -55% 0px", threshold: 0 },
    );

    for (const id of SECTION_IDS) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }

    return () => observer.disconnect();
  }, []);

  // Close the mobile menu on Escape (return focus), outside click and resize.
  useEffect(() => {
    if (!menuOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        headerRef.current &&
        event.target instanceof Node &&
        !headerRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };
    const media = window.matchMedia("(min-width: 768px)");
    const onMediaChange = () => {
      if (media.matches) setMenuOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    media.addEventListener("change", onMediaChange);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      media.removeEventListener("change", onMediaChange);
    };
  }, [menuOpen]);

  const handleLogoClick = (event: MouseEvent<HTMLAnchorElement>) => {
    setMenuOpen(false);
    if (pathname !== "/") return;
    event.preventDefault();
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <header
      ref={headerRef}
      className={cn(
        "sticky top-0 z-50 border-b bg-surface transition-colors duration-200",
        scrolled || menuOpen ? "border-line" : "border-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1152px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          onClick={handleLogoClick}
          className="focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-control sm:gap-2"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-brand text-on-brand sm:size-9">
            <Wallet
              className="size-[18px]"
              strokeWidth={2.25}
              aria-hidden="true"
            />
          </span>
          <span className="text-base font-semibold tracking-tight whitespace-nowrap text-ink sm:text-lg">
            My Finance
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 md:flex"
        >
          {LANDING_NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={active ? "location" : undefined}
                className={cn(
                  "focus-ring relative inline-flex h-10 items-center rounded-control px-3 text-sm font-medium transition-colors",
                  active
                    ? "text-ink"
                    : "text-ink-secondary hover:text-ink",
                )}
              >
                {item.label}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 bottom-1 h-0.5 rounded-full bg-brand"
                  />
                ) : null}
              </a>
            );
          })}
        </nav>

        <div className="hidden w-[200px] shrink-0 items-center justify-end gap-2 md:flex">
          {signedIn ? (
            <Link
              href="/dashboard"
              className={landingButtonClass({ variant: "primary", size: "sm" })}
            >
              Go to dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className={landingButtonClass({
                  variant: "text",
                  size: "sm",
                  className: "px-3",
                })}
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className={landingButtonClass({ variant: "primary", size: "sm" })}
              >
                Get started
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 md:hidden">
          {signedIn ? (
            <>
              <Link
                href="/dashboard"
                className={landingButtonClass({
                  variant: "primary",
                  size: "sm",
                  className: "hidden px-3 text-[13px] min-[360px]:inline-flex",
                })}
              >
                Go to dashboard
              </Link>
              <Link
                href="/dashboard"
                aria-label="Go to dashboard"
                className={landingButtonClass({
                  variant: "primary",
                  size: "sm",
                  className: "inline-flex px-3 min-[360px]:hidden",
                })}
              >
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <Link
              href="/signup"
              className={landingButtonClass({
                variant: "primary",
                size: "sm",
                className: "px-2.5 text-[13px] sm:px-3",
              })}
            >
              Get started
            </Link>
          )}

          <button
            ref={menuButtonRef}
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
            className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink hover:bg-subtle-strong"
          >
            {menuOpen ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div
          id="landing-mobile-menu"
          className="absolute inset-x-0 top-full border-b border-line bg-surface px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col">
            {LANDING_NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={closeMenu}
                className="focus-ring flex min-h-12 items-center rounded-control px-3 text-base font-medium text-ink-secondary hover:bg-subtle hover:text-ink"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-2">
            {signedIn ? (
              <Link
                href="/dashboard"
                onClick={closeMenu}
                className={landingButtonClass({
                  variant: "primary",
                  size: "sm",
                  className: "h-11 w-full",
                })}
              >
                Go to dashboard
              </Link>
            ) : (
              <Link
                href="/login"
                onClick={closeMenu}
                className={landingButtonClass({
                  variant: "secondary",
                  size: "sm",
                  className: "h-11 w-full",
                })}
              >
                Log in
              </Link>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
