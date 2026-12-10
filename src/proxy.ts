import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { API_URL } from "./lib/api-url";

const intlMiddleware = createMiddleware(routing);

/** The landing page: "/" or a bare locale such as "/vi" or "/vi/". */
const LANDING_PATH = new RegExp(`^/(?:(${routing.locales.join("|")})/?)?$`);

/**
 * better-auth's session cookie; over https it carries the __Secure- prefix.
 * Its presence only says "maybe signed in": /api/me makes the decision.
 */
const SESSION_COOKIES = ["better-auth.session_token", "__Secure-better-auth.session_token"];

/** A slow API must not hold the landing page hostage: past this, show it as usual. */
const SESSION_CHECK_MS = 3000;

type MeAnswer = { nativeLanguage: string | null; onboardingCompleted: boolean };

/**
 * Where a signed-in learner opening the landing page belongs, or null to show
 * the landing page. Only requests that carry a session cookie reach the API,
 * so visitors and crawlers get the static page with no extra round trip.
 * Any failure (unverified, expired, API down) falls back to the landing page.
 */
async function signedInDestination(request: NextRequest): Promise<string | null> {
  const match = LANDING_PATH.exec(request.nextUrl.pathname);
  if (!match) return null;
  if (!SESSION_COOKIES.some((name) => request.cookies.has(name))) return null;

  let me: MeAnswer;

  try {
    const response = await fetch(`${API_URL}/api/me`, {
      headers: { cookie: request.headers.get("cookie") ?? "" },
      cache: "no-store",
      signal: AbortSignal.timeout(SESSION_CHECK_MS),
    });
    if (!response.ok) return null;
    me = (await response.json()) as MeAnswer;
  } catch {
    return null;
  }

  if (me.onboardingCompleted && me.nativeLanguage) {
    // Same destination as after sign-in; the UI language follows the native language.
    return `/${me.nativeLanguage}/home`;
  }

  return `/${match[1] ?? routing.defaultLocale}/onboarding`;
}

// Next.js 16 name for what used to be middleware.ts.
export default async function proxy(request: NextRequest) {
  const destination = await signedInDestination(request);

  if (destination) {
    return NextResponse.redirect(new URL(destination, request.url));
  }

  return intlMiddleware(request);
}

export const config = {
  // Excludes api, trpc, _next, _vercel, the extension-less generated apple-icon
  // route and anything with a dot (static files), so OAuth callbacks, API paths
  // and the home-screen icon are never rewritten.
  matcher: "/((?!api|trpc|_next|_vercel|apple-icon|.*\\..*).*)",
};
