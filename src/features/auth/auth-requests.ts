import { authClient } from "@/lib/auth-client";

/**
 * Result-normalizing wrappers around the better-auth client. Each returns a
 * plain boolean so the UI can report the truth without ever rendering server
 * error text or codes (no account enumeration, T-01-02-03).
 */

/** Resolves true only when the verification email request succeeded. */
export async function requestVerificationResend({
  email,
  callbackURL,
}: {
  email: string;
  callbackURL: string;
}): Promise<boolean> {
  try {
    const result = await authClient.sendVerificationEmail({ email, callbackURL });

    return !result?.error;
  } catch {
    // Network or CORS failure: the request did not succeed.
    return false;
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
