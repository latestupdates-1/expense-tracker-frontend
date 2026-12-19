export interface LoginNotice {
  tone: "success" | "info";
  title: string;
  description?: string;
}

type SearchParamsRecord = Record<string, string | string[] | undefined>;

function firstValue(params: SearchParamsRecord, key: string): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Maps `/login` query flags to a friendly banner:
 *   `?registered=1`      account created, please sign in
 *   `?reason=expired`    session expired, please sign in again
 *   `?reason=unavailable` session could not be verified, please try again
 */
export function getLoginNotice(params: SearchParamsRecord): LoginNotice | null {
  if (firstValue(params, "registered") === "1") {
    return {
      tone: "success",
      title: "Account created",
      description:
        "Your account is ready. Sign in with your email and password to continue.",
    };
  }

  const reason = firstValue(params, "reason");
  if (reason === "expired") {
    return {
      tone: "info",
      title: "Your session has expired",
      description: "For your security, please sign in again to continue.",
    };
  }
  if (reason === "unavailable") {
    return {
      tone: "info",
      title: "We couldn't verify your session",
      description: "The server may be temporarily unavailable. Please try signing in again.",
    };
  }

  return null;
}
