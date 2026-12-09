import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import {
  OG_LOCALE,
  alternatesFor,
  ogImagePath,
  publicPageMetadata,
  siteUrl,
} from "@/lib/seo";
import { LOCALES } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("siteUrl", () => {
  it("falls back to the local origin when unset or blank", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(siteUrl()).toBe("http://localhost:3000");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "  ");
    expect(siteUrl()).toBe("http://localhost:3000");
  });

  it("returns the origin without a trailing slash and trims whitespace", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.test/");
    expect(siteUrl()).toBe("https://example.test");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", " https://example.test ");
    expect(siteUrl()).toBe("https://example.test");
  });

  it("throws for a value that is not an absolute http(s) URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "ftp://example.test");
    expect(() => siteUrl()).toThrow("absolute http(s) URL");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "not a url");
    expect(() => siteUrl()).toThrow("absolute http(s) URL");
  });
});

describe("alternatesFor", () => {
  it("is self-referential with all locales and x-default pointing at /en", () => {
    expect(alternatesFor("vi", "")).toEqual({
      canonical: "/vi",
      languages: { vi: "/vi", en: "/en", zh: "/zh", "x-default": "/en" },
    });
  });

  it("keeps the page path in every alternate", () => {
    const alternates = alternatesFor("zh", "/terms");
    expect(alternates.canonical).toBe("/zh/terms");
    expect(alternates.languages["x-default"]).toBe("/en/terms");
    expect(alternates.languages.vi).toBe("/vi/terms");
  });
});

describe("publicPageMetadata", () => {
  const base = {
    path: "" as const,
    title: "Title",
    description: "Description",
    ogAlt: "Alt text",
  };

  it.each(LOCALES)("carries the explicit OG image, locale and twitter card for %s", (locale) => {
    const meta = publicPageMetadata({ ...base, locale });
    const url = `/${locale}/opengraph-image`;

    expect(ogImagePath(locale)).toBe(url);
    expect(meta.openGraph?.images).toEqual([{ url, width: 1200, height: 630, alt: "Alt text" }]);
    expect(meta.twitter?.images).toEqual([url]);
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
    expect(meta.openGraph).toMatchObject({
      type: "website",
      siteName: "Polyglot",
      locale: OG_LOCALE[locale],
      url: `/${locale}`,
    });
  });

  it("maps locales to og:locale values", () => {
    expect(OG_LOCALE).toEqual({ vi: "vi_VN", en: "en_US", zh: "zh_CN" });
    const meta = publicPageMetadata({ ...base, locale: "vi" });
    expect(meta.openGraph).toMatchObject({ alternateLocale: ["en_US", "zh_CN"] });
  });

  it("wraps the title as absolute only when asked", () => {
    expect(publicPageMetadata({ ...base, locale: "en", absoluteTitle: true }).title).toEqual({
      absolute: "Title",
    });
    expect(publicPageMetadata({ ...base, locale: "en" }).title).toBe("Title");
  });

  it("omits robots by default and noindexes on request", () => {
    expect("robots" in publicPageMetadata({ ...base, locale: "en" })).toBe(false);
    expect(publicPageMetadata({ ...base, locale: "en", noindex: true }).robots).toEqual({
      index: false,
      follow: true,
    });
  });
});

const ORIGIN = "https://example.test";

describe("sitemap", () => {
  it("lists exactly the three landing URLs while legal pages are unreviewed", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);
    const entries = sitemap();

    expect(entries.map((e) => e.url)).toEqual([`${ORIGIN}/vi`, `${ORIGIN}/en`, `${ORIGIN}/zh`]);
  });

  it("gives every entry hreflang alternates with x-default pointing at /en", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);

    for (const entry of sitemap()) {
      const languages = entry.alternates?.languages ?? {};
      expect(Object.keys(languages).sort()).toEqual(["en", "vi", "x-default", "zh"]);
      expect(languages["x-default"]).toBe(`${ORIGIN}/en`);
      expect(languages.vi).toBe(`${ORIGIN}/vi`);
    }
  });

  it("never lists the root redirect or any signed-in or auth route", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);
    const urls = sitemap().map((e) => e.url);

    expect(urls).not.toContain(`${ORIGIN}/`);
    for (const url of urls) {
      expect(url).not.toMatch(/analyze|collections|saved|home|onboarding|sign-in|signup/);
    }
  });

  it("uses fixed lastModified dates", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);

    expect(sitemap().map((e) => e.lastModified)).toEqual(sitemap().map((e) => e.lastModified));
    expect(sitemap()[0].lastModified).toBe("2026-12-06");
  });

  it("adds the legal pages in every locale once they are reviewed", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);
    vi.resetModules();
    vi.doMock("@/features/legal/legal-status", () => ({
      LEGAL_REVIEWED: true,
      LEGAL_UPDATED: "2026-12-01",
    }));

    try {
      const reviewed = (await import("@/app/sitemap")).default();
      const urls = reviewed.map((e) => e.url);

      expect(reviewed).toHaveLength(9);
      expect(urls).toContain(`${ORIGIN}/zh/terms`);
      expect(urls).toContain(`${ORIGIN}/vi/privacy`);
    } finally {
      vi.doUnmock("@/features/legal/legal-status");
      vi.resetModules();
    }
  });
});

describe("robots", () => {
  it("allows the site, disallows the app and the API, and names the sitemap", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);
    const result = robots();

    expect(result.rules).toEqual({
      userAgent: "*",
      allow: "/",
      disallow: [
        "/*/analyze",
        "/*/collections",
        "/*/saved",
        "/*/home",
        "/*/onboarding",
        "/api/",
      ],
    });
    expect(result.sitemap).toBe(`${ORIGIN}/sitemap.xml`);
  });
});
