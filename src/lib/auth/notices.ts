export interface LoginNotice {
  tone: "success" | "info" | "warning";
  title: string;
  description?: string;
}

export const VERIFICATION_EXPIRED_NOTICE: LoginNotice = {
  tone: "warning",
  title: "Your verification session expired.",
  description: "Please sign in again.",
};

export const OTP_LOCKED_NOTICE: LoginNotice = {
  tone: "warning",
  title: "Too many incorrect attempts.",
  description: "Please sign in again.",
};

type SearchParamsRecord = Record<string, string | string[] | undefined>;

function firstValue(params: SearchParamsRecord, key: string): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Maps `/login` query flags to a friendly banner:
 *   `?registered=1`      account created, please sign in
 *   `?reset=success`     password was updated, please sign in
 *   `?reason=expired`    session expired, please sign in again
 *   `?reason=unavailable` session could not be verified, please try again
 */
export function getLoginNotice(params: SearchParamsRecord): LoginNotice | null {
  if (firstValue(params, "reset") === "success") {
    return {
      tone: "success",
      title: "Password updated.",
      description: "Sign in with your new password.",
    };
  }

  if (firstValue(params, "registered") === "1") {
    return {
      tone: "success",
      title: "Account created",
      description: "Your account is ready. You can now sign in.",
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
