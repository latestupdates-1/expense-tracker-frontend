"use client";

import { createContext, useContext } from "react";

interface ShellContextValue {
  /** True while the mobile navigation drawer is open (the FAB hides then). */
  mobileNavOpen: boolean;
}

export const ShellContext = createContext<ShellContextValue>({
  mobileNavOpen: false,
});

export function useShell(): ShellContextValue {
  return useContext(ShellContext);
}
