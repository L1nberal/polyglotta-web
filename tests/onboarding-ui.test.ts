import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { LOCALES, loadCatalog, renderLocalized, flatten } from "./helpers";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

import { LanguageWizard } from "@/features/onboarding/LanguageWizard";

const read = (relative: string) =>
  readFileSync(resolve(process.cwd(), relative), "utf8");

describe("LanguageWizard (D-11, D-12)", () => {
  it("renders a 3-card language grid with the step-1 prompt in each UI locale", () => {
    for (const locale of LOCALES) {
      const html = renderLocalized(locale, createElement(LanguageWizard));
      const catalog = flatten(loadCatalog(locale));

      expect(html.match(/<button/g)?.length, locale).toBe(3);
      expect(html).toContain(catalog["onboarding.nativeTitle"]!);
      expect(html).toContain("Tiếng Việt");
      expect(html).toContain("English");
      expect(html).toContain("中文");
    }
  });

  it("starts at step 1 with no error and no Back button", () => {
    const html = renderLocalized("en", createElement(LanguageWizard));

    expect(html).toContain("Step 1 of 2");
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("Back");
  });

  it("has no explicit Next button — selection auto-advances", () => {
    const source = read("src/features/onboarding/LanguageWizard.tsx");

    expect(source).toContain("setStep(2)");
    expect(source.toLowerCase()).not.toContain(">next<");
  });
});

describe("localized flows (LOC-01, ONBD-02)", () => {
  it("consumes catalogs instead of hardcoded strings", () => {
    expect(read("src/features/onboarding/LanguageWizard.tsx")).toContain("useTranslations");
    expect(read("src/features/auth/AuthCard.tsx")).toContain("useTranslations");
    expect(read("src/app/[locale]/(app)/analyze/page.tsx")).toContain("getTranslations");
    expect(read("src/app/[locale]/(app)/layout.tsx")).toContain("getTranslations");
  });

  it("renders the wizard validation message from the catalog, not a literal", () => {
    const source = read("src/features/onboarding/LanguageWizard.tsx");

    expect(source).toContain('t("errors.sameLanguage")');
    expect(source).not.toContain("must be different");
  });

  it("sends the user to their native-language subtree after onboarding", () => {
    expect(read("src/features/onboarding/LanguageWizard.tsx")).toContain("`/${native}/home`");
  });

  it("makes the (app) gate pull users back into their native-language subtree", () => {
    const layout = read("src/app/[locale]/(app)/layout.tsx");

    expect(layout).toContain("profile.nativeLanguage !== locale");
    expect(layout).toContain("/onboarding");
    expect(layout).toContain("/signup");
  });

  it("redirects the retired placeholder home to the analyze route", () => {
    const home = read("src/app/[locale]/(app)/home/page.tsx");
    const catalog = flatten(loadCatalog("en"));

    expect(home).toContain("redirect(`/${locale}/analyze`)");
    expect(home).not.toContain("getTranslations");
    expect(Object.keys(catalog).some((key) => key.startsWith("home."))).toBe(false);
  });
});
