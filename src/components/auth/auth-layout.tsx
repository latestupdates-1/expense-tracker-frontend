import Link from "next/link";
import type { ReactNode } from "react";

import { BrandLogo } from "@/components/layout/brand-logo";

/**
 * Shared auth shell for `/login`, `/signup` and `/forgot-password`.
 * Canvas background, a quiet top-left brand link home, and one 420px card
 * centered horizontally (vertically centered on desktop with 48px minimum
 * top padding; top-aligned with 24px top padding on mobile).
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="px-4 pt-4 sm:px-6 sm:pt-6">
        <Link
          href="/"
          aria-label="My Finance home"
          className="focus-ring inline-flex min-h-11 items-center rounded-control px-1 -ml-1"
        >
          <BrandLogo />
        </Link>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 pb-10 pt-6 md:items-center md:pb-12 md:pt-12">
        <div className="w-full max-w-[420px] rounded-card border border-line bg-surface p-6 min-[480px]:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
