import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SITE_NAME } from "@/lib/seo";
import { LOCALES, flatten, loadCatalog } from "./helpers";

// IN-04 / PUB-02: every auth and app page names itself in the browser tab with
// an existing catalog key, run through the locale layout's "%s | <site>" template.
// The pages read their copy with getTranslations({ locale, namespace }); the mock
// serves the real catalogs through the same translator next-intl builds.
vi.mock("next-intl/server", () => ({
  getTranslations: async ({ locale, namespace }: { locale: string; namespace: string }) =>
    createTranslator({ locale, messages: loadCatalog(locale), namespace } as never),
  getMessages: async () => ({}),
  setRequestLocale: () => {},
}));

// The layout imports next/font and the global stylesheet; neither runs in node.
vi.mock("@/app/[locale]/fonts", () => ({ displayFont: { variable: "" } }));
vi.mock("@/app/globals.css", () => ({}));

type MetadataModule = {
  generateMetadata: (props: {
    params: Promise<{ locale: string; collectionId?: string }>;
  }) => Promise<{ title?: unknown; robots?: unknown }>;
};

const PAGES = [
  {
    route: "sign-in",
    key: "auth.tabs.login",
    load: () => import("@/app/[locale]/(auth)/sign-in/page") as Promise<MetadataModule>,
  },
  {
    route: "signup",
    key: "auth.tabs.signup",
    load: () => import("@/app/[locale]/(auth)/signup/page") as Promise<MetadataModule>,
  },
  {
    route: "onboarding",
    key: "onboarding.nativeTitle",
    load: () => import("@/app/[locale]/(auth)/onboarding/page") as Promise<MetadataModule>,
  },
  {
    route: "analyze",
    key: "nav.analyze",
    load: () => import("@/app/[locale]/(app)/analyze/page") as Promise<MetadataModule>,
  },
  {
    route: "collections",
    key: "nav.collections",
    load: () => import("@/app/[locale]/(app)/collections/page") as Promise<MetadataModule>,
  },
  {
    route: "collections/[collectionId]",
    key: "nav.collections",
    load: () =>
      import("@/app/[locale]/(app)/collections/[collectionId]/page") as Promise<MetadataModule>,
  },
  {
    route: "collections/[collectionId]/study",
    key: "study.button",
    load: () =>
      import("@/app/[locale]/(app)/collections/[collectionId]/study/page") as Promise<MetadataModule>,
  },
] as const;

afterEach(() => {
  vi.doUnmock("@/lib/seo");
  vi.resetModules();
});

describe("locale layout title template", () => {
  it.each(LOCALES)("builds the %s template from SITE_NAME and keeps the landing default", async (locale) => {
    const layout = (await import("@/app/[locale]/layout")) as MetadataModule;
    const metadata = await layout.generateMetadata({ params: Promise.resolve({ locale }) });
    const messages = flatten(loadCatalog(locale));

    expect(metadata.title).toEqual({
      default: messages["meta.landing.title"],
      template: `%s | ${SITE_NAME}`,
    });
  });

  it("derives the template from SITE_NAME rather than hardcoding the brand", async () => {
    vi.resetModules();
    vi.doMock("@/lib/seo", async (importOriginal) => ({
      ...(await importOriginal<typeof import("@/lib/seo")>()),
      SITE_NAME: "Acme",
    }));

    const layout = (await import("@/app/[locale]/layout")) as MetadataModule;
    const metadata = await layout.generateMetadata({ params: Promise.resolve({ locale: "en" }) });

    expect(metadata.title).toMatchObject({ template: "%s | Acme" });
  });
});

describe.each(PAGES)("/$route page title (IN-04)", (page) => {
  it.each(LOCALES)("is the %s catalog value, with no robots of its own", async (locale) => {
    const module = await page.load();
    const metadata = await module.generateMetadata({ params: Promise.resolve({ locale }) });

    expect(metadata.title).toBe(flatten(loadCatalog(locale))[page.key]);
    expect(metadata).not.toHaveProperty("robots");
  });

  it("returns an empty object for an unknown locale", async () => {
    const module = await page.load();

    expect(await module.generateMetadata({ params: Promise.resolve({ locale: "xx" }) })).toEqual({});
  });
});

// T-06-93: a title reaches history, bookmarks, synced tabs and screen shares, so
// the dynamic pages use generic catalog titles. generateMetadata must never read
// the collection id or call any loader: a spy asserts zero calls.
describe.each(PAGES.filter((page) => page.route.includes("[collectionId]")))(
  "/$route title carries no learner data (T-06-93)",
  (page) => {
    it.each(LOCALES)("%s: no fetch, no loader, no id or placeholder in the title", async (locale) => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const collectionId = "0b6c1f0e-1c1e-4a39-9a55-5a0f7d9a1c11";

      try {
        const module = await page.load();
        const loaders = await import("@/features/collections/collections-server");
        const loaderSpies = [
          vi.spyOn(loaders, "fetchCollectionCards"),
          vi.spyOn(loaders, "fetchCollections"),
        ];
        const metadata = await module.generateMetadata({
          params: Promise.resolve({ locale, collectionId }),
        });

        expect(fetchSpy).not.toHaveBeenCalled();
        for (const spy of loaderSpies) expect(spy).not.toHaveBeenCalled();
        expect(metadata.title).toBe(flatten(loadCatalog(locale))[page.key]);
        expect(String(metadata.title)).not.toContain(collectionId);
        expect(String(metadata.title)).not.toMatch(/[{}]/);
      } finally {
        fetchSpy.mockRestore();
      }
    });
  },
);
