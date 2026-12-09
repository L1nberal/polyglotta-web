import { cache } from "react";
import { cookies } from "next/headers";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export type Profile = {
  id: string;
  name: string;
  email: string;
  nativeLanguage: string | null;
  targetLanguage: string | null;
  onboardingCompleted: boolean;
  /** The server's word-level switch from GET /api/me (G-05-12); absent reads as off. */
  wordLevels?: boolean;
  /** From GET /api/me; null = tour not yet seen, absent reads as seen. */
  tourCompletedAt?: string | null;
};

export type ServerSession =
  | { status: "unauthenticated" }
  | { status: "unverified" }
  | { status: "ok"; profile: Profile };

/**
 * Server-side session lookup for route gates (ONBD-01 / AUTH-03).
 *
 * Forwards the incoming cookie to the API origin's `/api/me`, which is guarded
 * by requireSession + requireVerified. The decision is made on the server from
 * the API's answer — never from client state.
 *
 * Memoized per server request (React `cache`): the (app) layout and the page
 * both gate on it, and without this each made its own /api/me round trip.
 */
export const getServerSession = cache(async function getServerSession(): Promise<ServerSession> {
  const cookieHeader = (await cookies()).toString();

  if (!cookieHeader) {
    return { status: "unauthenticated" };
  }

  let response: Response;

  try {
    response = await fetch(`${API_URL}/api/me`, {
      headers: { cookie: cookieHeader },
      cache: "no-store",
    });
  } catch {
    // API unreachable: fail closed.
    return { status: "unauthenticated" };
  }

  if (response.status === 403) {
    return { status: "unverified" };
  }

  if (!response.ok) {
    return { status: "unauthenticated" };
  }

  return { status: "ok", profile: (await response.json()) as Profile };
});
