import type { ReactNode } from "react";

import { AuthLayout } from "@/components/auth/auth-layout";
import { requireGuest } from "@/lib/auth/server";

/**
 * Auth route group (`/login`, `/signup`, `/forgot-password`). Reads the
 * session cookie on the server, so request-time rendering is required under
 * Cache Components.
 */
export const instant = false;

export default async function AuthPagesLayout({ children }: { children: ReactNode }) {
  // Signed-in users skip the auth pages and go to onboarding or dashboard.
  await requireGuest();

  return <AuthLayout>{children}</AuthLayout>;
}
