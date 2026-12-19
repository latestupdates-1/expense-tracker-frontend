"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Spinner } from "@/components/ui/spinner";
import { register } from "@/lib/api/auth";
import { mapRegisterError } from "@/lib/auth/errors";
import { validateSignup, type SignupErrors } from "@/lib/auth/validation";

import { AuthFormField } from "./auth-form-field";
import { AuthHeading } from "./auth-heading";
import { authLinkClassName } from "./auth-link";
import { PasswordInput } from "./password-input";
import { PasswordRequirements } from "./password-requirements";

const NAME_ID = "signup-name";
const EMAIL_ID = "signup-email";
const PASSWORD_ID = "signup-password";
const CONFIRM_PASSWORD_ID = "signup-confirm-password";
const PASSWORD_REQUIREMENTS_ID = "signup-password-requirements";

const FIELD_IDS: Record<keyof SignupErrors, string> = {
  name: NAME_ID,
  email: EMAIL_ID,
  password: PASSWORD_ID,
  confirmPassword: CONFIRM_PASSWORD_ID,
};

/**
 * Account creation form. Registration does not start a session: on success
 * the user is sent to `/login?registered=1` with a clear confirmation to sign
 * in with their new credentials.
 */
export function SignupForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<SignupErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function clearError(field: keyof SignupErrors) {
    setErrors((current) => {
      if (!current[field]) return current;
      return { ...current, [field]: undefined };
    });
  }

  function handleNameChange(value: string) {
    setName(value);
    setFormError(null);
    clearError("name");
  }

  function handleEmailChange(value: string) {
    setEmail(value);
    setFormError(null);
    clearError("email");
  }

  function handlePasswordChange(value: string) {
    setPassword(value);
    setFormError(null);
    setErrors((current) =>
      current.password || current.confirmPassword
        ? { ...current, password: undefined, confirmPassword: undefined }
        : current,
    );
  }

  function handleConfirmPasswordChange(value: string) {
    setConfirmPassword(value);
    setFormError(null);
    clearError("confirmPassword");
  }

  function focusField(field: keyof SignupErrors) {
    document.getElementById(FIELD_IDS[field])?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);

    const nextErrors = validateSignup({ name, email, password, confirmPassword });
    setErrors(nextErrors);
    const firstInvalid = (Object.keys(FIELD_IDS) as Array<keyof SignupErrors>).find(
      (field) => nextErrors[field],
    );
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }

    setSubmitting(true);
    try {
      await register({ name: name.trim(), email: email.trim(), password });
      router.replace("/login?registered=1");
    } catch (error) {
      const friendly = mapRegisterError(error);
      setFormError(friendly.message);
      if (friendly.fieldErrors) {
        const serverFieldErrors: SignupErrors = { ...friendly.fieldErrors };
        setErrors((current) => ({ ...current, ...serverFieldErrors }));
        const firstServerInvalid = (
          Object.keys(FIELD_IDS) as Array<keyof SignupErrors>
        ).find((field) => serverFieldErrors[field]);
        if (firstServerInvalid) {
          const field = firstServerInvalid;
          window.requestAnimationFrame(() => focusField(field));
        }
      }
      setSubmitting(false);
    }
  }

  return (
    <div>
      <AuthHeading
        title="Create your account"
        description="Start building a clearer picture of your finances."
      />

      {formError ? (
        <FormAlert
          tone="error"
          title="Couldn't create your account"
          description={formError}
          className="mb-5"
        />
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AuthFormField
          id={NAME_ID}
          name="name"
          label="Full name"
          type="text"
          autoComplete="name"
          placeholder="Your full name"
          value={name}
          onChange={(event) => handleNameChange(event.target.value)}
          error={errors.name}
          disabled={submitting}
        />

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

        <div>
          <PasswordInput
            id={PASSWORD_ID}
            name="password"
            label="Password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => handlePasswordChange(event.target.value)}
            error={errors.password}
            disabled={submitting}
            extraDescribedBy={PASSWORD_REQUIREMENTS_ID}
          />
          <PasswordRequirements
            id={PASSWORD_REQUIREMENTS_ID}
            password={password}
            className="mt-3"
          />
        </div>

        <PasswordInput
          id={CONFIRM_PASSWORD_ID}
          name="confirmPassword"
          label="Confirm password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => handleConfirmPasswordChange(event.target.value)}
          error={errors.confirmPassword}
          disabled={submitting}
        />

        <Button
          type="submit"
          size="lg"
          disabled={submitting}
          aria-busy={submitting || undefined}
          className="w-full font-semibold"
        >
          {submitting ? (
            <>
              <Spinner />
              Creating account…
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>

      <p className="mt-4 flex flex-wrap items-center justify-center gap-x-1 text-center text-sm text-ink-secondary">
        <span>Already have an account?</span>
        <Link href="/login" className={authLinkClassName}>
          Sign in
        </Link>
      </p>
    </div>
  );
}
