import { createAuthClient } from "better-auth/react";

/**
 * The client talks to the API origin (http://localhost:4000), NOT to the
 * Next.js origin — the API is what issues the session cookie.
 */
export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000",
});

export const { signIn, signUp, signOut, useSession } = authClient;
