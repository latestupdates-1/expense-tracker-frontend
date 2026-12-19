"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Spinner } from "@/components/ui/spinner";
import { login } from "@/lib/api/auth";
import { mapLoginError } from "@/lib/auth/errors";
import type { LoginNotice } from "@/lib/auth/notices";
import { validateLogin, type LoginErrors } from "@/lib/auth/validation";

import { AuthFormField } from "./auth-form-field";
import { AuthHeading } from "./auth-heading";
import { PasswordInput } from "./password-input";

const EMAIL_ID = "login-email";
const PASSWORD_ID = "login-password";

interface LoginFormProps {
  /** Banner from `/login?registered=1` or `/login?reason=…`. */
  notice?: LoginNotice | null;
}

/**
 * Sign-in form. On success the backend sets the HttpOnly `access_token`
 * cookie; the client only receives the sanitized user and routes onward based
 * on whether onboarding is complete.
 */
export function LoginForm({ notice: initialNotice = null }: LoginFormProps) {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<LoginNotice | null>(initialNotice);
  const [submitting, setSubmitting] = useState(false);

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setNotice(null);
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
      const { user } = await login({ email: email.trim(), password });
      router.replace(user.onboardingCompleted ? "/dashboard" : "/onboarding");
      router.refresh();
    } catch (error) {
      const friendly = mapLoginError(error);
      setFormError(friendly.message);
      if (friendly.fieldErrors) {
        setErrors((current) => ({ ...current, ...friendly.fieldErrors }));
      }
      setSubmitting(false);
    }
  }

  return (
    <div>
      <AuthHeading
        title="Welcome back"
        description="Sign in to continue managing your finances."
      />

      {notice ? (
        <FormAlert
          tone={notice.tone}
          title={notice.title}
          description={notice.description}
          className="mb-5"
        />
      ) : null}

      {formError ? (
        <FormAlert
          tone="error"
          title="Couldn't sign you in"
          description={formError}
          className="mb-5"
        />
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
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
        />

        <Button
          type="submit"
          disabled={submitting}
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

      <p className="mt-6 text-center text-sm text-ink-secondary">
        Don&apos;t have an account?{" "}
        <Link
          href="/signup"
          className="focus-ring rounded-sm font-medium text-brand-strong underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
