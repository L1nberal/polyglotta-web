import { authClient } from "@/lib/auth-client";

/**
 * Result-normalizing wrappers around the better-auth client. Each returns a
 * plain boolean or a small fixed-shape result so the UI can report the truth
 * without ever rendering server error text or codes (no account enumeration,
 * T-01-02-03).
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** The API's code when the one-email-per-minute cooldown refuses a resend. */
const API_ERROR_RESEND_COOLDOWN = "VERIFICATION_RESEND_COOLDOWN";

export type ResendResult =
  | { status: "sent" }
  | { status: "cooldown"; retryAfterSeconds: number }
  | { status: "failed" };

/**
 * Asks the API to resend the verification email. The API enforces the
 * cooldown; a refusal carries the seconds left so the screen can count down.
 */
export async function requestVerificationResend({
  email,
  callbackURL,
}: {
  email: string;
  callbackURL: string;
}): Promise<ResendResult> {
  try {
    const result = await authClient.sendVerificationEmail({ email, callbackURL });

    if (!result?.error) return { status: "sent" };

    const error = result.error as { code?: string; retryAfterSeconds?: unknown };
    const seconds = error.retryAfterSeconds;

    if (error.code === API_ERROR_RESEND_COOLDOWN && typeof seconds === "number" && seconds > 0) {
      return { status: "cooldown", retryAfterSeconds: Math.ceil(seconds) };
    }

    return { status: "failed" };
  } catch {
    // Network or CORS failure: the request did not succeed.
    return { status: "failed" };
  }
}

/**
 * Seconds left before the API accepts another resend for this email. Fails
 * open to 0: the countdown is only a hint, the API still enforces the limit.
 */
export async function fetchVerificationCooldown(email: string): Promise<number> {
  try {
    const response = await fetch(
      `${API_URL}/api/verification-email/cooldown?email=${encodeURIComponent(email)}`,
      { cache: "no-store" },
    );

    if (!response.ok) return 0;

    const body = (await response.json()) as { retryAfterSeconds?: unknown };
    const seconds = body.retryAfterSeconds;

    return typeof seconds === "number" && seconds > 0 ? Math.ceil(seconds) : 0;
  } catch {
    return 0;
  }
}

/** Resolves true only when the session was actually ended. */
export async function requestSignOut(): Promise<boolean> {
  try {
    const result = await authClient.signOut();

    return !result?.error;
  } catch {
    return false;
  }
}

/**
 * Signs out, then navigates to the localized signup page. Navigation happens
 * only after a confirmed sign-out (AUTH-05): on failure the session is still
 * live, so the user must not be presented as logged out.
 */
export async function signOutAndRedirect(
  locale: string,
  // Hard navigation so the server gate re-evaluates without the cookie.
  navigate: (url: string) => void = (url) => window.location.assign(url),
): Promise<boolean> {
  const signedOut = await requestSignOut();

  if (!signedOut) return false;

  navigate(`/${locale}/signup`);
  return true;
}
