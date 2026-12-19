import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Refreshes an expired access token before Server Components read the session.
 *
 * Server Components cannot set cookies. When the `access_token` cookie is
 * missing or expired but a `refresh_token` cookie exists, this Proxy calls the
 * backend `/auth/refresh` endpoint, then:
 * - rewrites the `Cookie` header for the downstream render so `getSession()`
 *   and other server helpers see the new access token;
 * - sets the new cookies on the response so the browser stores the rotated
 *   tokens.
 *
 * If the refresh fails the request continues unchanged. The server-side
 * session helper then redirects to `/login?reason=expired` as before.
 */

const SERVER_API_URL = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3000"
).replace(/\/+$/, "");

const ACCESS_COOKIE_NAME = "access_token";
const REFRESH_COOKIE_NAME = "refresh_token";
/** Refresh when the access token has less than this much time left. */
const EXPIRY_SKEW_MS = 30_000;

interface ParsedSetCookie {
  name: string;
  value: string;
  path?: string;
  maxAge?: number;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none";
}

function parseSetCookie(header: string): ParsedSetCookie | null {
  const [pair, ...attributes] = header.split(";");
  const separator = pair.indexOf("=");
  if (separator < 0) return null;

  const parsed: ParsedSetCookie = {
    name: pair.slice(0, separator).trim(),
    value: pair.slice(separator + 1).trim(),
  };

  for (const rawAttribute of attributes) {
    const attribute = rawAttribute.trim();
    const lower = attribute.toLowerCase();
    if (lower === "httponly") {
      parsed.httpOnly = true;
    } else if (lower === "secure") {
      parsed.secure = true;
    } else if (lower.startsWith("path=")) {
      parsed.path = attribute.slice("path=".length);
    } else if (lower.startsWith("max-age=")) {
      const maxAge = Number(attribute.slice("max-age=".length));
      if (Number.isFinite(maxAge)) parsed.maxAge = maxAge;
    } else if (lower.startsWith("samesite=")) {
      const value = attribute.slice("samesite=".length).toLowerCase();
      if (value === "lax" || value === "strict" || value === "none") {
        parsed.sameSite = value;
      }
    }
  }

  return parsed;
}

/**
 * Reads the access token's `exp` claim to decide whether a refresh is needed.
 * This is not a security check: the backend still verifies the signature and
 * expiry of every access token. It only avoids a refresh on every page load.
 */
function isAccessTokenFresh(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    ) as { exp?: unknown };
    return (
      typeof payload.exp === "number" &&
      payload.exp * 1000 > Date.now() + EXPIRY_SKEW_MS
    );
  } catch {
    return false;
  }
}

function isPrefetchRequest(request: NextRequest): boolean {
  return (
    request.headers.get("next-router-prefetch") !== null ||
    request.headers.get("purpose") === "prefetch"
  );
}

export async function proxy(request: NextRequest) {
  // Prefetch requests are page loads that the user has not opened yet.
  if (isPrefetchRequest(request)) {
    return NextResponse.next();
  }

  const accessToken = request.cookies.get(ACCESS_COOKIE_NAME)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE_NAME)?.value;
  if (!refreshToken || isAccessTokenFresh(accessToken)) {
    return NextResponse.next();
  }

  let refreshResponse: Response;
  try {
    refreshResponse = await fetch(`${SERVER_API_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Cookie: `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}`,
        // The backend checks Origin/Referer for CSRF protection on auth writes.
        Origin: request.headers.get("origin") ?? request.nextUrl.origin,
      },
      cache: "no-store",
    });
  } catch {
    return NextResponse.next();
  }

  if (!refreshResponse.ok) {
    return NextResponse.next();
  }

  const rawSetCookies =
    typeof refreshResponse.headers.getSetCookie === "function"
      ? refreshResponse.headers.getSetCookie()
      : [refreshResponse.headers.get("set-cookie")].filter(
          (value): value is string => typeof value === "string",
        );

  const renewed: ParsedSetCookie[] = [];
  for (const raw of rawSetCookies) {
    const cookie = parseSetCookie(raw);
    if (cookie) renewed.push(cookie);
  }
  if (renewed.length === 0) {
    return NextResponse.next();
  }

  const cookieValues = new Map(
    request.cookies.getAll().map((cookie) => [cookie.name, cookie.value]),
  );
  for (const cookie of renewed) {
    cookieValues.set(cookie.name, cookie.value);
  }

  const headers = new Headers(request.headers);
  headers.set(
    "cookie",
    Array.from(cookieValues.entries())
      .map(([name, value]) => `${name}=${value}`)
      .join("; "),
  );

  const response = NextResponse.next({ request: { headers } });
  for (const cookie of renewed) {
    response.cookies.set({
      name: cookie.name,
      value: cookie.value,
      ...(cookie.path ? { path: cookie.path } : {}),
      ...(cookie.maxAge !== undefined ? { maxAge: cookie.maxAge } : {}),
      httpOnly: cookie.httpOnly ?? true,
      secure: cookie.secure ?? process.env.NODE_ENV === "production",
      sameSite: cookie.sameSite ?? "lax",
    });
  }

  return response;
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/signup",
    "/forgot-password",
    "/onboarding",
    "/dashboard/:path*",
    "/transactions/:path*",
    "/categories/:path*",
    "/reports/:path*",
    "/settings/:path*",
  ],
};
