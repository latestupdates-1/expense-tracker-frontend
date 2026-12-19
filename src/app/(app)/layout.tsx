import type { ReactNode } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { requireCompletedUser } from "@/lib/auth/server";

/**
 * Protected application route group. Reads the session on the server, so
 * request-time rendering is required under Cache Components.
 */
export const instant = false;

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireCompletedUser();

  return (
    <AppShell
      user={{ id: user.id, name: user.name, email: user.email }}
      currency={user.currency}
    >
      {children}
    </AppShell>
  );
}
