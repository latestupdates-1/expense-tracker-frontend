/**
 * Client-side validation mirroring the backend auth DTOs
 * (`expense-tracker-backend/src/auth/dto/register.dto.ts` and `login.dto.ts`).
 * The backend remains authoritative; these checks only give immediate,
 * friendly feedback before a request is sent.
 */

export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 255;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PasswordRequirement {
  id: string;
  label: string;
  pattern: RegExp;
  error: string;
}

/** Character-class rules; length is handled separately (8–128 characters). */
export const PASSWORD_REQUIREMENTS: ReadonlyArray<PasswordRequirement> = [
  {
    id: "uppercase",
    label: "One uppercase letter",
    pattern: /[A-Z]/,
    error: "Password must contain at least one uppercase letter",
  },
  {
    id: "lowercase",
    label: "One lowercase letter",
    pattern: /[a-z]/,
    error: "Password must contain at least one lowercase letter",
  },
  {
    id: "number",
    label: "One number",
    pattern: /[0-9]/,
    error: "Password must contain at least one number",
  },
  {
    id: "special",
    label: "One special character",
    pattern: /[^A-Za-z0-9\s]/,
    error: "Password must contain at least one special character",
  },
];

export function isPasswordLengthValid(password: string): boolean {
  return password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH;
}

export function validateEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return "Email is required";
  if (email.length > EMAIL_MAX_LENGTH) {
    return `Email must not exceed ${EMAIL_MAX_LENGTH} characters`;
  }
  if (!EMAIL_PATTERN.test(email)) return "Enter a valid email address";
  return undefined;
}

export function validatePassword(value: string): string | undefined {
  if (!value) return "Password is required";
  if (value.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`;
  }
  if (value.length > PASSWORD_MAX_LENGTH) {
    return `Password must not exceed ${PASSWORD_MAX_LENGTH} characters`;
  }
  for (const requirement of PASSWORD_REQUIREMENTS) {
    if (!requirement.pattern.test(value)) return requirement.error;
  }
  return undefined;
}

/* -------------------------------------------------------------------------- */
/* Login                                                                      */
/* -------------------------------------------------------------------------- */

export interface LoginValues {
  email: string;
  password: string;
}

export type LoginErrors = Partial<Record<keyof LoginValues, string>>;

export function validateLogin(values: LoginValues): LoginErrors {
  const errors: LoginErrors = {};
  const emailError = validateEmail(values.email);
  if (emailError) errors.email = emailError;
  if (!values.password) errors.password = "Password is required";
  return errors;
}

/* -------------------------------------------------------------------------- */
/* Signup                                                                     */
/* -------------------------------------------------------------------------- */

export interface SignupValues {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export type SignupErrors = Partial<Record<keyof SignupValues, string>>;

export function validateSignup(values: SignupValues): SignupErrors {
  const errors: SignupErrors = {};

  const name = values.name.trim();
  if (!name) {
    errors.name = "Full name is required";
  } else if (name.length < NAME_MIN_LENGTH) {
    errors.name = `Full name must be at least ${NAME_MIN_LENGTH} characters long`;
  } else if (name.length > NAME_MAX_LENGTH) {
    errors.name = `Full name must not exceed ${NAME_MAX_LENGTH} characters`;
  }

  const emailError = validateEmail(values.email);
  if (emailError) errors.email = emailError;

  const passwordError = validatePassword(values.password);
  if (passwordError) errors.password = passwordError;

  if (!values.confirmPassword) {
    errors.confirmPassword = "Please confirm your password";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords do not match";
  }

  return errors;
}

/* -------------------------------------------------------------------------- */
/* Verification codes                                                         */
/* -------------------------------------------------------------------------- */

export const OTP_LENGTH = 6;

/** Keeps digits only and caps the value at six digits. */
export function sanitizeOtpCode(value: string): string {
  return value.replace(/\D+/g, "").slice(0, OTP_LENGTH);
}

export function isOtpComplete(value: string): boolean {
  return /^\d{6}$/.test(value);
}

/* -------------------------------------------------------------------------- */
/* Password reset                                                             */
/* -------------------------------------------------------------------------- */

export interface ResetPasswordValues {
  code: string;
  newPassword: string;
  confirmPassword: string;
}

export type ResetPasswordErrors = Partial<Record<keyof ResetPasswordValues, string>>;

export function validateResetPassword(values: ResetPasswordValues): ResetPasswordErrors {
  const errors: ResetPasswordErrors = {};

  if (!values.code) {
    errors.code = "Enter the 6-digit code from your email";
  } else if (!isOtpComplete(values.code)) {
    errors.code = "Enter the 6-digit code from your email";
  }

  const passwordError = validatePassword(values.newPassword);
  if (passwordError) errors.newPassword = passwordError;

  if (!values.confirmPassword) {
    errors.confirmPassword = "Please confirm your new password";
  } else if (values.confirmPassword !== values.newPassword) {
    errors.confirmPassword = "Passwords don't match";
  }

  return errors;
}

/* -------------------------------------------------------------------------- */
/* Password strength                                                          */
/* -------------------------------------------------------------------------- */

export type PasswordStrengthLevel = 1 | 2 | 3 | 4;

export interface PasswordStrength {
  /** 0 when the field is empty, otherwise 1 (Weak) to 4 (Strong). */
  score: 0 | PasswordStrengthLevel;
  label: "" | "Weak" | "Fair" | "Good" | "Strong";
}

const STRENGTH_LABELS = ["Weak", "Fair", "Good", "Strong"] as const;

/**
 * Lightweight, rule-based strength hint. It only measures how many of the
 * backend's requirements are met (plus a bonus for longer passwords), so it
 * always agrees with the checklist shown beneath the field.
 */
export function getPasswordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: "" };

  const metRequirements = PASSWORD_REQUIREMENTS.filter((rule) =>
    rule.pattern.test(password),
  ).length;
  const lengthMet = password.length >= PASSWORD_MIN_LENGTH;
  const total = metRequirements + (lengthMet ? 1 : 0); // 0–5

  let level: PasswordStrengthLevel;
  if (total <= 1) level = 1;
  else if (total === 2) level = 2;
  else if (total === 3) level = 3;
  else level = 4;

  if (password.length >= 12 && metRequirements === PASSWORD_REQUIREMENTS.length) {
    level = 4;
  }

  return { score: level, label: STRENGTH_LABELS[level - 1] };
}
