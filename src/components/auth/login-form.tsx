"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Spinner } from "@/components/ui/spinner";
import {
  isOtpChallenge,
  login,
  resendLoginOtp,
  verifyLoginOtp,
  type LoginOtpChallenge,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type { AuthUser } from "@/lib/api/types";
import {
  mapLoginError,
  mapResendOtpError,
  mapVerifyOtpError,
} from "@/lib/auth/errors";
import {
  OTP_LOCKED_NOTICE,
  VERIFICATION_EXPIRED_NOTICE,
  type LoginNotice,
} from "@/lib/auth/notices";
import {
  isOtpComplete,
  sanitizeOtpCode,
  validateLogin,
  type LoginErrors,
} from "@/lib/auth/validation";

import { AuthFormField } from "./auth-form-field";
import { AuthHeading } from "./auth-heading";
import { authLinkClassName, authTextButtonClassName } from "./auth-link";
import { PasswordInput } from "./password-input";
import { RateLimitAlert } from "./rate-limit-alert";
import { ResendButton } from "./resend-button";
import {
  createCountdown,
  useRemainingSeconds,
  type Countdown,
} from "./use-countdown";
import { VerificationCodeInput } from "./verification-code-input";

const EMAIL_ID = "login-email";
const PASSWORD_ID = "login-password";
const CODE_ID = "login-code";
const REMEMBER_ID = "login-remember-device";

type Step = "credentials" | "otp";

interface LoginFormProps {
  /** Banner from `/login?registered=1`, `?reset=success` or `?reason=…`. */
  notice?: LoginNotice | null;
}

/**
 * Two-step sign-in:
 *   1. Email + password. A successful response either starts the session
 *      (when OTP is not required) or switches to the emailed-code step.
 *   2. Six-digit code with auto-submit, resend cooldown and trusted-device
 *      checkbox. Success uses the same post-login routing as step 1.
 *
 * Passwords and codes live only in component state and are cleared as soon
 * as they are no longer needed. The HttpOnly cookies are never read here.
 */
export function LoginForm({ notice: initialNotice = null }: LoginFormProps) {
  const router = useRouter();

  const [step, setStep] = useState<Step>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<LoginNotice | null>(initialNotice);
  const [submitting, setSubmitting] = useState(false);
  const [rateLimit, setRateLimit] = useState<Countdown | null>(null);
  const rateLimitRemaining = useRemainingSeconds(rateLimit);

  const [challenge, setChallenge] = useState<LoginOtpChallenge | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [otpFormError, setOtpFormError] = useState<string | null>(null);
  const [otpRateLimit, setOtpRateLimit] = useState<Countdown | null>(null);
  const otpRateLimitRemaining = useRemainingSeconds(otpRateLimit);
  const [rememberDevice, setRememberDevice] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState<Countdown | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resendLimitReached, setResendLimitReached] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const codeInputRef = useRef<HTMLInputElement>(null);
  const verifyLockRef = useRef(false);

  // `/login?reset=success`: show the banner from the server, then strip the
  // flag from the URL without navigating or reloading.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("reset") === "success") {
      url.searchParams.delete("reset");
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, []);

  const returnToCredentials = useCallback(
    (next: { banner?: LoginNotice | null; announcement?: string } = {}) => {
      verifyLockRef.current = false;
      setStep("credentials");
      setPassword("");
      setErrors({});
      setFormError(null);
      setRateLimit(null);
      setChallenge(null);
      setCode("");
      setCodeError(null);
      setOtpFormError(null);
      setOtpRateLimit(null);
      setRememberDevice(false);
      setVerifying(false);
      setResending(false);
      setResendCooldown(null);
      setResendNotice(null);
      setResendError(null);
      setResendLimitReached(false);
      setAnnouncement(next.announcement ?? "");
      if (next.banner !== undefined) setBanner(next.banner);
      window.requestAnimationFrame(() => document.getElementById(EMAIL_ID)?.focus());
    },
    [],
  );

  // Browser Back from step 2 returns to the credentials step instead of
  // leaving the page with stale challenge state.
  useEffect(() => {
    if (step !== "otp") return;
    const onPopState = () => returnToCredentials({});
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [step, returnToCredentials]);

  function finishLogin(user: AuthUser) {
    router.replace(user.onboardingCompleted ? "/dashboard" : "/onboarding");
    router.refresh();
  }

  function enterOtpStep(next: LoginOtpChallenge) {
    setChallenge(next);
    setStep("otp");
    setCode("");
    setCodeError(null);
    setOtpFormError(null);
    setOtpRateLimit(null);
    setRememberDevice(false);
    setResending(false);
    setResendCooldown(createCountdown(next.resendAvailableInSeconds));
    setResendNotice(null);
    setResendError(null);
    setResendLimitReached(false);
    setAnnouncement(`Verification code sent to ${next.maskedEmail}`);
    // Keep the URL on /login, but add a history entry so Back returns here.
    window.history.pushState(
      { ...(window.history.state ?? {}), __loginOtp: true },
      "",
      window.location.href,
    );
    window.requestAnimationFrame(() => codeInputRef.current?.focus());
  }

  function handleEmailChange(value: string) {
    setEmail(value);
    setFormError(null);
    if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
  }

  function handlePasswordChange(value: string) {
    setPassword(value);
    setFormError(null);
    if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
  }

  async function handleCredentialsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || rateLimitRemaining > 0) return;

    setBanner(null);
    setFormError(null);

    const nextErrors = validateLogin({ email, password });
    setErrors(nextErrors);
    if (nextErrors.email) {
      document.getElementById(EMAIL_ID)?.focus();
      return;
    }
    if (nextErrors.password) {
      document.getElementById(PASSWORD_ID)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const result = await login({ email: email.trim(), password });
      // Clear the password as soon as the login request returns.
      setPassword("");
      if (isOtpChallenge(result)) {
        setSubmitting(false);
        enterOtpStep(result);
        return;
      }
      finishLogin(result.user);
    } catch (error) {
      setPassword("");
      const friendly = mapLoginError(error);
      if (friendly.rateLimitSeconds !== undefined) {
        setFormError(null);
        setRateLimit(createCountdown(friendly.rateLimitSeconds));
        setSubmitting(false);
        return;
      }
      setFormError(friendly.message);
      if (friendly.fieldErrors) {
        setErrors((current) => ({ ...current, ...friendly.fieldErrors }));
      }
      setSubmitting(false);
      if (error instanceof ApiError && error.status === 401) {
        window.requestAnimationFrame(() => document.getElementById(PASSWORD_ID)?.focus());
      } else if (friendly.fieldErrors?.email) {
        document.getElementById(EMAIL_ID)?.focus();
      } else if (friendly.fieldErrors?.password) {
        document.getElementById(PASSWORD_ID)?.focus();
      }
    }
  }

  async function submitCode(rawCode: string) {
    if (!isOtpComplete(rawCode)) return;
    if (verifyLockRef.current || otpRateLimitRemaining > 0) return;
    verifyLockRef.current = true;
    setVerifying(true);
    setCodeError(null);
    setOtpFormError(null);
    setResendNotice(null);
    setResendError(null);

    let succeeded = false;
    try {
      const { user } = await verifyLoginOtp({ code: rawCode, rememberDevice });
      succeeded = true;
      setCode("");
      finishLogin(user);
    } catch (error) {
      const mapped = mapVerifyOtpError(error);
      switch (mapped.kind) {
        case "invalid": {
          setCode("");
          const n = mapped.attemptsRemaining;
          setCodeError(
            n === 1
              ? "That code is incorrect. 1 attempt left."
              : `That code is incorrect. ${n} attempts left.`,
          );
          window.requestAnimationFrame(() => codeInputRef.current?.focus());
          break;
        }
        case "expired":
          returnToCredentials({ banner: VERIFICATION_EXPIRED_NOTICE });
          return;
        case "too-many-attempts":
          returnToCredentials({ banner: OTP_LOCKED_NOTICE });
          return;
        case "rate-limited":
          setOtpRateLimit(createCountdown(mapped.retryAfterSeconds));
          break;
        case "error":
          setOtpFormError(mapped.message);
          break;
      }
    } finally {
      if (!succeeded) {
        verifyLockRef.current = false;
        setVerifying(false);
      }
    }
  }

  function handleCodeChange(nextValue: string) {
    const sanitized = sanitizeOtpCode(nextValue);
    setCode(sanitized);
    if (codeError) setCodeError(null);
    if (otpFormError) setOtpFormError(null);
    if (resendNotice) setResendNotice(null);
    if (resendError) setResendError(null);
    if (
      isOtpComplete(sanitized) &&
      !verifyLockRef.current &&
      !verifying &&
      otpRateLimitRemaining === 0 &&
      !resendLimitReached
    ) {
      void submitCode(sanitized);
    }
  }

  function handleVerifySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (verifying || verifyLockRef.current) return;
    if (!isOtpComplete(code) || otpRateLimitRemaining > 0) return;
    void submitCode(code);
  }

  async function handleResend() {
    if (resending || resendLimitReached) return;
    if (resendCooldown && resendCooldown.deadline > Date.now()) return;
    setResending(true);
    setResendError(null);
    setResendNotice(null);
    try {
      const result = await resendLoginOtp();
      setChallenge(result);
      setResendCooldown(createCountdown(result.resendAvailableInSeconds));
      setCode("");
      setCodeError(null);
      setOtpFormError(null);
      setResendNotice("We sent you a new code.");
      window.requestAnimationFrame(() => codeInputRef.current?.focus());
    } catch (error) {
      const mapped = mapResendOtpError(error);
      switch (mapped.kind) {
        case "cooldown":
          setResendCooldown(createCountdown(mapped.retryAfterSeconds));
          break;
        case "limit":
          setResendLimitReached(true);
          setResendNotice(null);
          break;
        case "expired":
          returnToCredentials({ banner: VERIFICATION_EXPIRED_NOTICE });
          return;
        case "error":
          setResendError(mapped.message);
          break;
      }
    } finally {
      setResending(false);
    }
  }

  function handleUseDifferentAccount() {
    returnToCredentials({});
  }

  return (
    <div>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {step === "otp" && challenge ? (
        <div>
          <AuthHeading
            title="Check your email"
            description={`We sent a 6-digit code to ${challenge.maskedEmail}. It expires in ${Math.max(
              1,
              Math.round(challenge.expiresInSeconds / 60),
            )} minutes.`}
          />

          <form onSubmit={handleVerifySubmit} noValidate className="space-y-4">
            <VerificationCodeInput
              id={CODE_ID}
              value={code}
              onChange={handleCodeChange}
              error={codeError ?? undefined}
              hint="Can't find it? Check your spam folder."
              disabled={verifying}
              inputRef={codeInputRef}
              autoFocus
            />

            <div>
              <label
                htmlFor={REMEMBER_ID}
                className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink"
              >
                <input
                  id={REMEMBER_ID}
                  name="rememberDevice"
                  type="checkbox"
                  checked={rememberDevice}
                  onChange={(event) => setRememberDevice(event.target.checked)}
                  disabled={verifying}
                  aria-describedby={`${REMEMBER_ID}-hint`}
                  className="focus-ring size-4 shrink-0 rounded border-line accent-brand"
                />
                <span>Trust this device for 30 days</span>
              </label>
              <p
                id={`${REMEMBER_ID}-hint`}
                className="mt-0.5 pl-[26px] text-[13px] leading-relaxed text-ink-secondary"
              >
                Only use this on a device you own.
              </p>
            </div>

            {otpRateLimit && otpRateLimitRemaining > 0 ? (
              <RateLimitAlert countdown={otpRateLimit} remaining={otpRateLimitRemaining} />
            ) : null}

            {otpFormError ? (
              <FormAlert
                tone="error"
                title="Couldn't verify the code"
                description={otpFormError}
              />
            ) : null}

            <Button
              type="submit"
              size="lg"
              disabled={!isOtpComplete(code) || verifying || otpRateLimitRemaining > 0}
              aria-busy={verifying || undefined}
              className="w-full font-semibold"
            >
              {verifying ? (
                <>
                  <Spinner />
                  Verifying…
                </>
              ) : (
                "Verify and sign in"
              )}
            </Button>
          </form>

          <div className="mt-4 text-center text-sm text-ink-secondary">
            {resendLimitReached ? (
              <div>
                <p>You&apos;ve reached the resend limit.</p>
                <button
                  type="button"
                  onClick={() => returnToCredentials({})}
                  className={authTextButtonClassName}
                >
                  Sign in again
                </button>
              </div>
            ) : (
              <p className="flex flex-wrap items-center justify-center gap-x-1.5">
                <span>Didn&apos;t get a code?</span>
                <ResendButton
                  cooldown={resendCooldown}
                  resending={resending}
                  onResend={() => {
                    void handleResend();
                  }}
                  disabled={verifying}
                />
              </p>
            )}

            {resendNotice ? (
              <p role="status" className="mt-1 text-[13px] text-brand-strong">
                {resendNotice}
              </p>
            ) : null}
            {resendError ? (
              <p role="alert" className="mt-1 text-[13px] text-expense-strong">
                {resendError}
              </p>
            ) : null}

            <div className="mt-1">
              <button
                type="button"
                onClick={handleUseDifferentAccount}
                className={authTextButtonClassName}
              >
                Use a different account
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <AuthHeading
            title="Welcome back"
            description="Sign in to continue managing your finances."
          />

          {banner ? (
            <FormAlert
              tone={banner.tone}
              title={banner.title}
              description={banner.description}
              onDismiss={() => setBanner(null)}
              className="mb-5"
            />
          ) : null}

          <form onSubmit={handleCredentialsSubmit} noValidate className="space-y-4">
            <AuthFormField
              id={EMAIL_ID}
              name="email"
              label="Email"
              type="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              autoFocus
              value={email}
              onChange={(event) => handleEmailChange(event.target.value)}
              error={errors.email}
              disabled={submitting}
            />

            <PasswordInput
              id={PASSWORD_ID}
              name="password"
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => handlePasswordChange(event.target.value)}
              error={errors.password}
              disabled={submitting}
              labelAction={
                <Link
                  href="/forgot-password"
                  className="focus-ring -my-2 inline-flex min-h-11 items-center rounded-sm px-1 text-[13px] font-medium text-brand-strong underline-offset-4 hover:underline"
                >
                  Forgot password?
                </Link>
              }
            />

            {rateLimit && rateLimitRemaining > 0 ? (
              <RateLimitAlert countdown={rateLimit} remaining={rateLimitRemaining} />
            ) : null}

            {formError ? (
              <FormAlert tone="error" title="Couldn't sign you in" description={formError} />
            ) : null}

            <Button
              type="submit"
              size="lg"
              disabled={submitting || rateLimitRemaining > 0}
              aria-busy={submitting || undefined}
              className="w-full font-semibold"
            >
              {submitting ? (
                <>
                  <Spinner />
                  Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </Button>
          </form>

          <p className="mt-4 flex flex-wrap items-center justify-center gap-x-1 text-center text-sm text-ink-secondary">
            <span>Don&apos;t have an account?</span>
            <Link href="/signup" className={authLinkClassName}>
              Create one
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
