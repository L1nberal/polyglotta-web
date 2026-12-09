/**
 * Pure field validators for the auth form (D-09: inline validation on blur).
 * They return a stable error code (or null) so the UI layer decides how to
 * word it — the API remains the real enforcement point.
 */

export type FieldError = "nameRequired" | "emailRequired" | "emailInvalid" | "passwordTooShort";

export const MIN_PASSWORD_LENGTH = 8;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateName(value: string): FieldError | null {
  return value.trim().length === 0 ? "nameRequired" : null;
}

export function validateEmail(value: string): FieldError | null {
  const trimmed = value.trim();

  if (trimmed.length === 0) return "emailRequired";

  return EMAIL_PATTERN.test(trimmed) ? null : "emailInvalid";
}

export function validatePassword(value: string): FieldError | null {
  return value.length < MIN_PASSWORD_LENGTH ? "passwordTooShort" : null;
}
