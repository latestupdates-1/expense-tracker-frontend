import type { ReactNode } from "react";

import { BrandLogo } from "@/components/layout/brand-logo";

import { AuthBrandPanel } from "./auth-brand-panel";

/**
 * Split-screen auth shell:
 *   - `<768px`  no split screen: compact logo header above the form.
 *   - `768px+`  brand panel (narrower on tablet) beside a form column that
 *               centers content up to 420px wide.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas md:grid md:grid-cols-[minmax(0,38%)_minmax(0,62%)] lg:grid-cols-[minmax(0,45%)_minmax(0,55%)]">
      <AuthBrandPanel />

      <div className="flex min-h-dvh flex-col px-5 py-5 sm:px-6 md:px-8 md:py-8 lg:px-12 lg:py-10">
        <div className="md:hidden">
          <BrandLogo />
        </div>

        <main className="flex flex-1 items-start justify-center py-8 md:items-center md:py-10">
          <div className="w-full max-w-[420px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
