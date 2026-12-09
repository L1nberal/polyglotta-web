import { defineRouting } from "next-intl/routing";

/**
 * [locale] URL routing (not pure cookie): localized, crawlable URLs are what
 * the Phase 6 SEO work hangs off, so the convention is fixed now.
 *
 * Locale detection order in the proxy: URL prefix, `locale` cookie, then
 * `accept-language`, then the default. The API sets the `locale` cookie to the
 * user's native language when onboarding completes (ONBD-02, D-06).
 */
export const routing = defineRouting({
  locales: ["vi", "en", "zh"],
  defaultLocale: "en",
  // The HTML alternates and the sitemap are the single hreflang source
  // (x-default -> /en). The proxy's Link header would point x-default at the
  // redirecting "/" and contradict them.
  alternateLinks: false,
  localeCookie: {
    // Same cookie the API writes on onboarding completion.
    name: "locale",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  },
});

export type Locale = (typeof routing.locales)[number];
