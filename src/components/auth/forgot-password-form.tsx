"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Spinner } from "@/components/ui/spinner";
import { forgotPassword, resetPassword } from "@/lib/api/auth";
import {
  mapForgotPasswordError,
  mapResetPasswordError,
  RESET_CODE_INVALID_MESSAGE,
} from "@/lib/auth/errors";
import { validateEmail, validateResetPassword } from "@/lib/auth/validation";

import { AuthFormField } from "./auth-form-field";
import { AuthHeading } from "./auth-heading";
import { authLinkClassName, authTextButtonClassName } from "./auth-link";
import { PasswordInput } from "./password-input";
import { PasswordRequirements } from "./password-requirements";
import { RateLimitAlert } from "./rate-limit-alert";
import { ResendButton } from "./resend-button";
import {
  createCountdown,
  useRemainingSeconds,
  type Countdown,
} from "./use-countdown";
import { VerificationCodeInput } from "./verification-code-input";

const EMAIL_ID = "forgot-email";
const CODE_ID = "forgot-code";
const NEW_PASSWORD_ID = "forgot-new-password";
const CONFIRM_PASSWORD_ID = "forgot-confirm-password";
const PASSWORD_REQUIREMENTS_ID = "forgot-password-requirements";

type Step = "request" | "reset";

/**
 * Password reset in two internal steps:
 *   1. Request a code by email. The backend always returns 200, so the UI
 *      never reveals whether an account exists.
 *   2. Enter the code and choose a new password. Success returns to
 *      `/login?reset=success` without starting a session.
 */
export function ForgotPasswordForm() {
  const router = useRouter();

  const [step, setStep] = useState<Step>("request");
  const [announcement, setAnnouncement] = useState("");

  // Step 1
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [requestRateLimit, setRequestRateLimit] = useState<Countdown | null>(null);
  const requestRateRemaining = useRemainingSeconds(requestRateLimit);
  const [expiresInSeconds, setExpiresInSeconds] = useState(600);

  // Step 2
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | undefined>(undefined);
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordError, setNewPasswordError] = useState<string | undefined>(undefined);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmError, setConfirmError] = useState<string | undefined>(undefined);
  const [resetError, setResetError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetRateLimit, setResetRateLimit] = useState<Countdown | null>(null);
  const resetRateRemaining = useRemainingSeconds(resetRateLimit);

  // Resend
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState<Countdown | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  const codeInputRef = useRef<HTMLInputElement>(null);
  const resetLockRef = useRef(false);

  const resetValidation = validateResetPassword({ code, newPassword, confirmPassword });
  const resetFormValid =
    !resetValidation.code &&
    !resetValidation.newPassword &&
    !resetValidation.confirmPassword;
  const expiryMinutes = Math.max(1, Math.round(expiresInSeconds / 60));

  function handleEmailChange(value: string) {
    setEmail(value);
    setRequestError(null);
    if (emailError) setEmailError(undefined);
  }

  async function handleRequestSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || requestRateRemaining > 0) return;

    setRequestError(null);
    const nextEmailError = validateEmail(email);
    if (nextEmailError) {
      setEmailError(nextEmailError);
      document.getElementById(EMAIL_ID)?.focus();
      return;
    }
    setEmailError(undefined);

    setSending(true);
    try {
      const result = await forgotPassword({ email: email.trim() });
      setExpiresInSeconds(result.expiresInSeconds);
      setResendCooldown(createCountdown(result.resendAvailableInSeconds));
      setCode("");
      setCodeError(undefined);
      setNewPassword("");
      setNewPasswordError(undefined);
      setConfirmPassword("");
      setConfirmError(undefined);
      setResetError(null);
      setResetRateLimit(null);
      setResending(false);
      setResendNotice(null);
      setResendError(null);
      setStep("reset");
      setAnnouncement("Code sent. Enter the code and choose a new password.");
      window.requestAnimationFrame(() => codeInputRef.current?.focus());
    } catch (error) {
      const mapped = mapForgotPasswordError(error);
      if (mapped.rateLimitSeconds !== undefined) {
        setRequestError(null);
        setRequestRateLimit(createCountdown(mapped.rateLimitSeconds));
      } else {
        setRequestError(mapped.message);
        if (mapped.fieldErrors?.email) {
          setEmailError(mapped.fieldErrors.email);
          document.getElementById(EMAIL_ID)?.focus();
        }
      }
    } finally {
      setSending(false);
    }
  }

  function handleCodeChange(value: string) {
    setCode(value);
    if (codeError) setCodeError(undefined);
    if (resetError) setResetError(null);
    if (resendNotice) setResendNotice(null);
  }

  function handleNewPasswordChange(value: string) {
    setNewPassword(value);
    if (newPasswordError) setNewPasswordError(undefined);
    if (confirmError) setConfirmError(undefined);
    if (resetError) setResetError(null);
  }

  function handleConfirmPasswordChange(value: string) {
    setConfirmPassword(value);
    if (confirmError) setConfirmError(undefined);
    if (resetError) setResetError(null);
  }

  function handleConfirmBlur() {
    if (!confirmPassword) return;
    if (confirmPassword !== newPassword) {
      setConfirmError("Passwords don't match");
    } else if (confirmError) {
      setConfirmError(undefined);
    }
  }

  async function attemptReset() {
    if (submitting || resetLockRef.current || resetRateRemaining > 0) return;

    setResetError(null);
    const nextErrors = validateResetPassword({ code, newPassword, confirmPassword });
    setCodeError(nextErrors.code);
    setNewPasswordError(nextErrors.newPassword);
    setConfirmError(nextErrors.confirmPassword);

    if (nextErrors.code) {
      document.getElementById(CODE_ID)?.focus();
      return;
    }
    if (nextErrors.newPassword) {
      document.getElementById(NEW_PASSWORD_ID)?.focus();
      return;
    }
    if (nextErrors.confirmPassword) {
      document.getElementById(CONFIRM_PASSWORD_ID)?.focus();
      return;
    }

    resetLockRef.current = true;
    setSubmitting(true);
    setResendNotice(null);
    try {
      await resetPassword({ email: email.trim(), code, newPassword });
      // Clear sensitive state; the reset endpoint never starts a session.
      setCode("");
      setNewPassword("");
      setConfirmPassword("");
      setCodeError(undefined);
      setNewPasswordError(undefined);
      setConfirmError(undefined);
      setResetError(null);
      setResetRateLimit(null);
      setResendNotice(null);
      setResendError(null);
      router.replace("/login?reset=success");
    } catch (error) {
      const mapped = mapResetPasswordError(error);
      switch (mapped.kind) {
        case "code-invalid":
          setCode("");
          setCodeError(RESET_CODE_INVALID_MESSAGE);
          window.requestAnimationFrame(() => codeInputRef.current?.focus());
          break;
        case "fields": {
          const fieldErrors = mapped.fieldErrors;
          let firstInvalidId: string | null = null;
          if (fieldErrors.code) {
            setCodeError(fieldErrors.code);
            firstInvalidId = CODE_ID;
          }
          if (fieldErrors.newPassword) {
            setNewPasswordError(fieldErrors.newPassword);
            if (!firstInvalidId) firstInvalidId = NEW_PASSWORD_ID;
          }
          setResetError(fieldErrors.email ?? mapped.message);
          if (firstInvalidId) {
            const targetId = firstInvalidId;
            window.requestAnimationFrame(() => document.getElementById(targetId)?.focus());
          }
          break;
        }
        case "rate-limited":
          setResetRateLimit(createCountdown(mapped.retryAfterSeconds));
          break;
        case "error":
          setResetError(mapped.message);
          break;
      }
      resetLockRef.current = false;
      setSubmitting(false);
    }
  }

  function handleResetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void attemptReset();
  }

  function handleResetKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (!(event.target instanceof HTMLInputElement)) return;
    // With a disabled submit button the browser skips implicit submission;
    // run the same validation so Enter still surfaces field errors.
    if (resetFormValid && !submitting && resetRateRemaining === 0) return;
    event.preventDefault();
    if (resetLockRef.current || submitting) return;
    void attemptReset();
  }

  async function handleResend() {
    if (resending) return;
    if (resendCooldown && resendCooldown.deadline > Date.now()) return;
    setResending(true);
    setResendError(null);
    setResendNotice(null);
    try {
      const result = await forgotPassword({ email: email.trim() });
      setExpiresInSeconds(result.expiresInSeconds);
      setResendCooldown(createCountdown(result.resendAvailableInSeconds));
      setCode("");
      setCodeError(undefined);
      setResendNotice("If an account exists, we've sent a new code.");
      window.requestAnimationFrame(() => codeInputRef.current?.focus());
    } catch (error) {
      const mapped = mapForgotPasswordError(error);
      if (mapped.rateLimitSeconds !== undefined) {
        setResendCooldown(createCountdown(mapped.rateLimitSeconds));
        setResendError("Too many attempts. Please try again later.");
      } else {
        setResendError(mapped.message);
      }
    } finally {
      setResending(false);
    }
  }

  function handleUseDifferentEmail() {
    resetLockRef.current = false;
    setStep("request");
    setCode("");
    setCodeError(undefined);
    setNewPassword("");
    setNewPasswordError(undefined);
    setConfirmPassword("");
    setConfirmError(undefined);
    setResetError(null);
    setResetRateLimit(null);
    setSubmitting(false);
    setResending(false);
    setResendCooldown(null);
    setResendNotice(null);
    setResendError(null);
    setEmailError(undefined);
    setRequestError(null);
    setRequestRateLimit(null);
    setAnnouncement("Enter your email to request a new code.");
    window.requestAnimationFrame(() => document.getElementById(EMAIL_ID)?.focus());
  }

  return (
    <div>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {step === "request" ? (
        <div>
          <AuthHeading
            title="Reset your password"
            description="Enter your email and we'll send you a 6-digit code."
          />

          <form onSubmit={handleRequestSubmit} noValidate className="space-y-4">
            <AuthFormField
              id={EMAIL_ID}
              name="email"
              label="Email"
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              autoFocus
              value={email}
              onChange={(event) => handleEmailChange(event.target.value)}
              error={emailError}
              disabled={sending}
            />

            {requestRateLimit && requestRateRemaining > 0 ? (
              <RateLimitAlert
                countdown={requestRateLimit}
                remaining={requestRateRemaining}
              />
            ) : null}

            {requestError ? (
              <FormAlert
                tone="error"
                title="Couldn't send a code"
                description={requestError}
              />
            ) : null}

            <Button
              type="submit"
              size="lg"
              disabled={sending || requestRateRemaining > 0}
              aria-busy={sending || undefined}
              className="w-full font-semibold"
            >
              {sending ? (
                <>
                  <Spinner />
                  Sending…
                </>
              ) : (
                "Send code"
              )}
            </Button>
          </form>

          <p className="mt-4 text-center">
            <Link href="/login" className={authLinkClassName}>
              ← Back to sign in
            </Link>
          </p>
        </div>
      ) : (
        <div>
          <AuthHeading
            title="Enter your code"
            description={`If an account exists for ${email.trim()}, we've sent a 6-digit code. It expires in ${expiryMinutes} minutes.`}
          />

          <form
            onSubmit={handleResetSubmit}
            onKeyDown={handleResetKeyDown}
            noValidate
            className="space-y-4"
          >
            <VerificationCodeInput
              id={CODE_ID}
              value={code}
              onChange={handleCodeChange}
              error={codeError}
              disabled={submitting}
              inputRef={codeInputRef}
              autoFocus
            />

            <div>
              <PasswordInput
                id={NEW_PASSWORD_ID}
                name="newPassword"
                label="New password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => handleNewPasswordChange(event.target.value)}
                error={newPasswordError}
                disabled={submitting}
                extraDescribedBy={PASSWORD_REQUIREMENTS_ID}
              />
              <PasswordRequirements
                id={PASSWORD_REQUIREMENTS_ID}
                password={newPassword}
                className="mt-3"
              />
            </div>

            <PasswordInput
              id={CONFIRM_PASSWORD_ID}
              name="confirmPassword"
              label="Confirm new password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => handleConfirmPasswordChange(event.target.value)}
              onBlur={handleConfirmBlur}
              error={confirmError}
              disabled={submitting}
            />

            {resetRateLimit && resetRateRemaining > 0 ? (
              <RateLimitAlert countdown={resetRateLimit} remaining={resetRateRemaining} />
            ) : null}

            {resetError ? (
              <FormAlert
                tone="error"
                title="Couldn't reset your password"
                description={resetError}
              />
            ) : null}

            <Button
              type="submit"
              size="lg"
              disabled={!resetFormValid || submitting || resetRateRemaining > 0}
              aria-busy={submitting || undefined}
              className="w-full font-semibold"
            >
              {submitting ? (
                <>
                  <Spinner />
                  Resetting…
                </>
              ) : (
                "Reset password"
              )}
            </Button>
          </form>

          <div className="mt-4 text-center text-sm text-ink-secondary">
            <p className="flex flex-wrap items-center justify-center gap-x-1.5">
              <span>Didn&apos;t get a code?</span>
              <ResendButton
                cooldown={resendCooldown}
                resending={resending}
                onResend={() => {
                  void handleResend();
                }}
                disabled={submitting}
              />
            </p>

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
                onClick={handleUseDifferentEmail}
                className={authTextButtonClassName}
              >
                Use a different email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
