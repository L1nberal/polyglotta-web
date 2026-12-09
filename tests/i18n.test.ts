import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { settingsErrorKey, studyErrorKey, studyNoticeKey } from "@/features/study/study-errors";
import { LOCALES, flatten, loadCatalog } from "./helpers";

/** Keys present in `base` but absent from `other`. */
function missingKeys(base: Record<string, string>, other: Record<string, string>) {
  return Object.keys(base).filter((key) => !(key in other));
}

/** ICU placeholders such as {name} in a message, sorted for comparison. */
function placeholders(message: string): string[] {
  return [...message.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort();
}

const catalogs = Object.fromEntries(
  LOCALES.map((locale) => [locale, flatten(loadCatalog(locale))]),
) as Record<(typeof LOCALES)[number], Record<string, string>>;

describe("message catalogs (LOC-01, D-15)", () => {
  it("ships a catalog for each of vi, en and zh", () => {
    for (const locale of LOCALES) {
      expect(Object.keys(catalogs[locale]).length).toBeGreaterThan(0);
    }
  });

  it("has exactly the same keys in every locale", () => {
    for (const locale of LOCALES) {
      expect(missingKeys(catalogs.en, catalogs[locale]), `${locale} is missing keys`).toEqual([]);
      expect(missingKeys(catalogs[locale], catalogs.en), `${locale} has extra keys`).toEqual([]);
    }
  });

  it("uses the same placeholders in every locale", () => {
    for (const key of Object.keys(catalogs.en)) {
      for (const locale of LOCALES) {
        expect(placeholders(catalogs[locale][key]!), `${locale}:${key}`).toEqual(
          placeholders(catalogs.en[key]!),
        );
      }
    }
  });

  it("has no empty messages", () => {
    for (const locale of LOCALES) {
      for (const [key, message] of Object.entries(catalogs[locale])) {
        expect(message.trim().length, `${locale}:${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("covers the nav, auth, onboarding, analysis, collections and study namespaces", () => {
    const namespaces = new Set(Object.keys(catalogs.en).map((key) => key.split(".")[0]));

    for (const namespace of [
      "nav",
      "auth",
      "onboarding",
      "analysis",
      "collections",
      "study",
      "landing",
      "publicNav",
      "meta",
      "legal",
      "tour",
    ]) {
      expect(namespaces.has(namespace), namespace).toBe(true);
    }
  });

  it("keeps the placeholders in tour.counter and tour.announce in every locale", () => {
    for (const locale of LOCALES) {
      expect(placeholders(catalogs[locale]["tour.counter"]!), locale).toEqual(["current", "total"]);
      expect(placeholders(catalogs[locale]["tour.announce"]!), locale).toEqual([
        "current",
        "title",
        "total",
      ]);
    }
  });

  it("has the Help menu copy nav.help and nav.showTour in every locale (D-19)", () => {
    const expected = {
      en: ["Help", "Show tour"],
      vi: ["Trợ giúp", "Xem lại hướng dẫn"],
      zh: ["帮助", "查看导览"],
    } as const;

    for (const locale of LOCALES) {
      expect(catalogs[locale]["nav.help"], locale).toBe(expected[locale][0]);
      expect(catalogs[locale]["nav.showTour"], locale).toBe(expected[locale][1]);
    }
  });

  it("keeps the {date} placeholder in legal.updated in every locale", () => {
    for (const locale of LOCALES) {
      expect(placeholders(catalogs[locale]["legal.updated"]!), locale).toEqual(["date"]);
    }
  });

  it("maps study codes to the documented catalog keys", () => {
    expect(studyErrorKey("STUDY_RATE_LIMITED")).toBe("errors.rateLimited");
    expect(studyErrorKey("STUDY_INVALID_TIME_ZONE")).toBe("errors.timeZone");
    expect(studyErrorKey("NETWORK_ERROR")).toBe("errors.network");
    expect(studyErrorKey("INTERNAL_ERROR")).toBe("errors.generic");
    expect(studyErrorKey("SOMETHING_UNKNOWN")).toBe("errors.generic");

    expect(studyNoticeKey("CARD_NOT_FOUND")).toBe("notice.cardGone");
    for (const code of ["STUDY_CARD_NOT_DUE", "STUDY_NEW_LIMIT_REACHED", "STUDY_REVIEW_LIMIT_REACHED"]) {
      expect(studyNoticeKey(code), code).toBe("notice.refreshed");
    }
    expect(studyNoticeKey("STUDY_RATE_LIMITED")).toBeNull();
    expect(studyNoticeKey("SOMETHING_UNKNOWN")).toBeNull();

    expect(settingsErrorKey("COLLECTION_INVALID_INPUT")).toBe("collections.cards.form.errors.invalid");
    expect(settingsErrorKey("COLLECTION_NOT_FOUND")).toBe("collections.errors.notFound");
    expect(settingsErrorKey("COLLECTION_RATE_LIMITED")).toBe("collections.errors.rateLimited");
    expect(settingsErrorKey("NETWORK_ERROR")).toBe("study.errors.network");
    expect(settingsErrorKey("SOMETHING_UNKNOWN")).toBe("study.errors.generic");
  });

  it("has every key the study error mappers can return in every locale (T-04-33)", () => {
    const codes = [
      "STUDY_RATE_LIMITED",
      "STUDY_INVALID_TIME_ZONE",
      "NETWORK_ERROR",
      "INTERNAL_ERROR",
      "CARD_NOT_FOUND",
      "STUDY_CARD_NOT_DUE",
      "STUDY_NEW_LIMIT_REACHED",
      "STUDY_REVIEW_LIMIT_REACHED",
      "COLLECTION_INVALID_INPUT",
      "COLLECTION_NOT_FOUND",
      "COLLECTION_RATE_LIMITED",
      "SOMETHING_UNKNOWN",
    ];
    const keys = new Set<string>();

    for (const code of codes) {
      keys.add(`study.${studyErrorKey(code)}`);
      const notice = studyNoticeKey(code);

      if (notice !== null) {
        keys.add(`study.${notice}`);
      }

      keys.add(settingsErrorKey(code));
    }

    expect(keys.size).toBeGreaterThan(5);

    for (const locale of LOCALES) {
      for (const key of keys) {
        expect(catalogs[locale][key], `${locale}:${key}`).toBeTruthy();
      }
    }
  });

  it("has no saved namespace and no nav.saved key (the My words page is retired)", () => {
    for (const locale of LOCALES) {
      const keys = Object.keys(catalogs[locale]);

      expect(
        keys.filter((key) => key === "nav.saved" || key.startsWith("saved.")),
        `${locale} still has retired saved copy`,
      ).toEqual([]);
      expect(catalogs[locale]["nav.collections"], `${locale}:nav.collections`).toBeTruthy();
    }
  });

  it("detects a missing key (the parity check actually fails)", () => {
    const broken = { ...catalogs.vi };
    delete broken["auth.google"];

    expect(missingKeys(catalogs.en, broken)).toEqual(["auth.google"]);
  });
});

describe("next-intl wiring (D-14, D-16)", () => {
  const read = (relative: string) =>
    readFileSync(resolve(process.cwd(), relative), "utf8");

  it("declares vi, en, zh with en as the default", () => {
    const routing = read("src/i18n/routing.ts");

    expect(routing).toContain('locales: ["vi", "en", "zh"]');
    expect(routing).toContain('defaultLocale: "en"');
  });

  it("uses proxy.ts with a matcher that excludes api, _next and _vercel", () => {
    const proxy = read("src/proxy.ts");

    expect(proxy).toContain("createMiddleware");
    expect(proxy).toContain("api|trpc|_next|_vercel");
  });

  it("loads catalogs from messages/{locale}.json in the request config", () => {
    const request = read("src/i18n/request.ts");

    expect(request).toContain("messages/${locale}.json");
    expect(request).toContain("routing.defaultLocale");
  });

  it("wraps the app in the next-intl plugin and provider", () => {
    expect(read("next.config.ts")).toContain("createNextIntlPlugin");
    expect(read("src/app/[locale]/layout.tsx")).toContain("NextIntlClientProvider");
    expect(read("src/app/[locale]/layout.tsx")).toContain("lang={locale}");
  });

  it("has no manual language switcher in the UI sources", () => {
    for (const file of [
      "src/features/auth/AuthCard.tsx",
      "src/features/onboarding/LanguageWizard.tsx",
      "src/app/[locale]/(app)/layout.tsx",
    ]) {
      expect(read(file).toLowerCase(), file).not.toContain("switcher");
    }
  });
});
