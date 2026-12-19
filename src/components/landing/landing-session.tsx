"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { getMe } from "@/lib/api/auth";

/**
 * Auth state for the public landing page. Starts logged out so the static HTML
 * is complete, then checks the session once after mount. Errors are ignored:
 * the logged-out actions stay in place.
 */
const LandingSessionContext = createContext(false);

export function LandingSessionProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    getMe()
      .then(() => {
        if (active) setSignedIn(true);
      })
      .catch(() => {
        // 401 or network failure: keep the logged-out state.
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <LandingSessionContext.Provider value={signedIn}>
      {children}
    </LandingSessionContext.Provider>
  );
}

export function useLandingSession(): boolean {
  return useContext(LandingSessionContext);
}
