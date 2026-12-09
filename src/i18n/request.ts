import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";

/**
 * Resolves the locale for a request and loads its catalog.
 * Order: [locale] URL segment, then the `locale` cookie, then the default.
 * The cookie is consulted only when the URL carries no valid locale (e.g. a
 * 404), so `[locale]` pages can prerender instead of becoming dynamic.
 */
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  let locale: string = routing.defaultLocale;

  if (hasLocale(routing.locales, requested)) {
    locale = requested;
  } else {
    // cookies() is a request-time API: call it only when the URL gives no locale.
    const cookieLocale = (await cookies()).get("locale")?.value;
    if (hasLocale(routing.locales, cookieLocale)) locale = cookieLocale;
  }

  return {
    locale,
    // Fixed global default: avoids server/client markup drift from the host zone.
    timeZone: "UTC",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
