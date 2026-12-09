import type { Metadata } from "next";
import { routing, type Locale } from "@/i18n/routing";
import { DEFAULT_SITE_URL, parseSiteOrigin } from "@/lib/site-url";

/**
 * Pure SEO helpers (no React, no next-intl): the public origin, hreflang
 * alternates and Open Graph/Twitter metadata for every public page. Tested in
 * `tests/seo.test.ts`.
 */

export const SITE_NAME = "Polyglot";
export { DEFAULT_SITE_URL };
/** Last copy change of the landing page. A fixed date, never `new Date()`. */
export const LANDING_UPDATED = "2026-12-06";

/**
 * Origin of the public site, read from NEXT_PUBLIC_SITE_URL at build time.
 * Blank or unset falls back to the local dev origin (dev server and tests);
 * anything that is not an absolute http(s) URL is a configuration error. The
 * production-build guard (unset, blank or CI-loopback origins fail the build)
 * lives in next.config.ts via assertBuildSiteUrl, not here: dynamic app pages
 * call this per request and must not throw at runtime.
 */
export function siteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (raw === "") return DEFAULT_SITE_URL;
  return parseSiteOrigin(raw);
}

export function absoluteUrl(path: string): string {
  return siteUrl() + path;
}

export type PublicPath = "" | "/privacy" | "/terms";

/**
 * Self-referential canonical plus hreflang for every locale. x-default points
 * at the default locale's page (a 200 URL), not the redirecting "/".
 */
export function alternatesFor(locale: Locale, path: PublicPath) {
  const languages: Record<string, string> = {};
  for (const l of routing.locales) languages[l] = `/${l}${path}`;
  languages["x-default"] = `/${routing.defaultLocale}${path}`;
  return { canonical: `/${locale}${path}`, languages };
}

export const OG_LOCALE: Record<Locale, string> = {
  vi: "vi_VN",
  en: "en_US",
  zh: "zh_CN",
};

export function ogImagePath(locale: Locale): string {
  return `/${locale}/opengraph-image`;
}

export type PublicPageMetadataInput = {
  locale: Locale;
  path: PublicPath;
  title: string;
  description: string;
  ogAlt: string;
  /** Use the title as-is instead of running it through the root template. */
  absoluteTitle?: boolean;
  noindex?: boolean;
};

/**
 * Metadata for one public page. openGraph.images and twitter.images are set
 * explicitly: a page-level openGraph object otherwise drops the file-convention
 * image (RESEARCH Pitfall 3).
 */
export function publicPageMetadata({
  locale,
  path,
  title,
  description,
  ogAlt,
  absoluteTitle,
  noindex,
}: PublicPageMetadataInput): Metadata {
  const image = ogImagePath(locale);
  const metadata: Metadata = {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: alternatesFor(locale, path),
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: OG_LOCALE[locale],
      alternateLocale: routing.locales
        .filter((l) => l !== locale)
        .map((l) => OG_LOCALE[l]),
      url: `/${locale}${path}`,
      title,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: ogAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
  if (noindex) metadata.robots = { index: false, follow: true };
  return metadata;
}

/**
 * JSON-LD builders. Plain objects only: no rating, review, offer or price field
 * anywhere, because the product cannot back those claims.
 */
export function websiteJsonLd({ locale, description }: { locale: Locale; description: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    // Legal pages reference this node by @id instead of describing the site again.
    "@id": absoluteUrl(`/${locale}`) + "#website",
    name: SITE_NAME,
    url: absoluteUrl(`/${locale}`),
    inLanguage: locale,
    description,
  };
}

/**
 * A plain page of the site (the legal pages). It points at the landing's
 * WebSite node by @id only, so each locale has exactly one WebSite description.
 */
export function webPageJsonLd({
  locale,
  path,
  name,
  description,
}: {
  locale: Locale;
  path: PublicPath;
  name: string;
  description: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    url: absoluteUrl(`/${locale}${path}`),
    name,
    description,
    inLanguage: locale,
    isPartOf: { "@id": absoluteUrl(`/${locale}`) + "#website" },
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: siteUrl(),
  };
}

export function webApplicationJsonLd({
  locale,
  description,
}: {
  locale: Locale;
  description: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    url: absoluteUrl(`/${locale}`),
    description,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web",
    inLanguage: locale,
  };
}

/**
 * JSON.stringify does not sanitize strings that could close the script tag, so
 * every "<" becomes its unicode escape (Next json-ld guide).
 */
export function serializeJsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
