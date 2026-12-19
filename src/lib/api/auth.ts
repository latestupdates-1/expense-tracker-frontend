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

/** Log in; the backend sets the HttpOnly `access_token` cookie on success. */
export function login(input: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>("/api/v1/auth/login", {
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
