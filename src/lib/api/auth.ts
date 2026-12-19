import { apiRequest } from "@/lib/api/client";
import type {
  AuthUser,
  CompleteOnboardingInput,
  UpdatePreferencesInput,
} from "@/lib/api/types";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface RegisteredUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface LoginSuccess {
  user: AuthUser;
  requiresOtp?: false;
}

/** Response when the password was valid and an emailed code is required. */
export interface LoginOtpChallenge {
  requiresOtp: true;
  maskedEmail: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
}

export type LoginResult = LoginSuccess | LoginOtpChallenge;

export function isOtpChallenge(result: LoginResult): result is LoginOtpChallenge {
  return result.requiresOtp === true;
}

/**
 * Register a new account. The backend does not create a session here, so the
 * caller must send the user to `/login` afterwards.
 */
export function register(input: RegisterInput): Promise<{ user: RegisteredUser }> {
  return apiRequest<{ user: RegisteredUser }>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * Log in. The backend either sets the HttpOnly session cookies and returns the
 * user, or (when email OTP is required) sets the HttpOnly `login_challenge`
 * cookie and returns the masked email and timing details.
 */
export function login(input: {
  email: string;
  password: string;
}): Promise<LoginResult> {
  return apiRequest<LoginResult>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Finish signing in with the emailed 6-digit code. */
export function verifyLoginOtp(input: {
  code: string;
  rememberDevice?: boolean;
}): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>("/api/v1/auth/login/verify-otp", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Request a new login verification code for the current challenge. */
export function resendLoginOtp(): Promise<LoginOtpChallenge> {
  return apiRequest<LoginOtpChallenge>("/api/v1/auth/login/resend-otp", {
    method: "POST",
  });
}

export interface ForgotPasswordResult {
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
}

/** Request a password-reset code. Always resolves 200 whether or not the account exists. */
export function forgotPassword(input: { email: string }): Promise<ForgotPasswordResult> {
  return apiRequest<ForgotPasswordResult>("/api/v1/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * Reset the password with an emailed code. Does not create a session; the
 * backend also revokes existing sessions and trusted devices.
 */
export function resetPassword(input: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<Record<string, never>> {
  return apiRequest<Record<string, never>>("/api/v1/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getMe(): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>("/api/v1/auth/me");
}

/** Clear the session cookie. Safe to call even if the session already expired. */
export function logout(): Promise<Record<string, never>> {
  return apiRequest<Record<string, never>>("/api/v1/auth/logout", {
    method: "POST",
  });
}

export function updatePreferences(
  input: UpdatePreferencesInput,
): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>("/api/v1/users/me/preferences", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function completeOnboarding(
  input: CompleteOnboardingInput,
): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>("/api/v1/onboarding/complete", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
