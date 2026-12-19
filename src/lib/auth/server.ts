import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import type { AuthUser, Category } from "@/lib/api/types";

/**
 * Server-side session helpers.
 *
 * The backend keeps the access token in an HttpOnly `access_token` cookie.
 * On the server we forward that cookie to `GET /api/v1/auth/me` (the browser
 * never exposes or reads it from JavaScript). These helpers are only imported
 * by Server Components / layouts.
 */

const SERVER_API_URL = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3000"
).replace(/\/+$/, "");

const AUTH_COOKIE_NAME = "access_token";

export type SessionFailureReason = "missing" | "expired" | "unavailable";

export type SessionResult =
  | { status: "authenticated"; user: AuthUser }
  | { status: "unauthenticated"; reason: SessionFailureReason };

async function getAccessToken(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  return token && token.length > 0 ? token : null;
}

/** Resolves the current session, distinguishing expired from unavailable API. */
export async function getSession(): Promise<SessionResult> {
  const token = await getAccessToken();
  if (!token) {
    return { status: "unauthenticated", reason: "missing" };
  }

  let response: Response;
  try {
    response = await fetch(`${SERVER_API_URL}/api/v1/auth/me`, {
      headers: {
        Accept: "application/json",
        Cookie: `${AUTH_COOKIE_NAME}=${token}`,
      },
      cache: "no-store",
    });
  } catch {
    return { status: "unauthenticated", reason: "unavailable" };
  }

  if (response.status === 401) {
    return { status: "unauthenticated", reason: "expired" };
  }
  if (!response.ok) {
    return { status: "unauthenticated", reason: "unavailable" };
  }

  const payload = (await response.json().catch(() => null)) as
    | { success?: boolean; data?: { user?: AuthUser } }
    | null;
  const user = payload?.success ? payload.data?.user : undefined;
  if (!user) {
    return { status: "unauthenticated", reason: "unavailable" };
  }

  return { status: "authenticated", user };
}

export function loginPathForReason(reason: SessionFailureReason): string {
  return reason === "missing" ? "/login" : `/login?reason=${reason}`;
}

/**
 * Guard for the application shell: signed-out visitors go to `/login`, and
 * signed-in users who have not finished onboarding go to `/onboarding`.
 */
export async function requireCompletedUser(): Promise<AuthUser> {
  const session = await getSession();
  if (session.status !== "authenticated") {
    redirect(loginPathForReason(session.reason));
  }
  if (!session.user.onboardingCompleted) {
    redirect("/onboarding");
  }
  return session.user;
}

/**
 * Guard for `/onboarding`: signed-out visitors go to `/login`; users who
 * already completed onboarding go straight to their dashboard.
 */
export async function requireOnboardingUser(): Promise<AuthUser> {
  const session = await getSession();
  if (session.status !== "authenticated") {
    redirect(loginPathForReason(session.reason));
  }
  if (session.user.onboardingCompleted) {
    redirect("/dashboard");
  }
  return session.user;
}

/**
 * Guard for `/login`, `/signup` and `/forgot-password`: users who already
 * have a valid session are sent to the right place instead of seeing the auth
 * forms again.
 */
export async function requireGuest(): Promise<void> {
  const session = await getSession();
  if (session.status === "authenticated") {
    redirect(session.user.onboardingCompleted ? "/dashboard" : "/onboarding");
  }
}

/**
 * Fetches the signed-in user's categories on the server (used by the
 * onboarding Categories step). Returns `null` on any failure so the client
 * can show a recoverable error with a retry action.
 */
export async function getServerCategories(): Promise<Category[] | null> {
  const token = await getAccessToken();
  if (!token) return null;

  try {
    const response = await fetch(`${SERVER_API_URL}/api/v1/categories`, {
      headers: {
        Accept: "application/json",
        Cookie: `${AUTH_COOKIE_NAME}=${token}`,
      },
      cache: "no-store",
    });
    if (!response.ok) return null;

    const payload = (await response.json().catch(() => null)) as
      | { success?: boolean; data?: { categories?: Category[] } }
      | null;
    const categories = payload?.success ? payload.data?.categories : undefined;
    return Array.isArray(categories) ? categories : null;
  } catch {
    return null;
  }
}
