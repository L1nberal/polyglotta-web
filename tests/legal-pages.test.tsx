import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { createTranslator } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LegalSectionDef } from "@/features/legal/legal-content";
import { PRIVACY_SECTIONS, TERMS_SECTIONS } from "@/features/legal/legal-content";
import { LOCALES, flatten, loadCatalog } from "./helpers";

// The pages read their copy with getTranslations({ locale, namespace }); the
// mock serves the real catalogs through the same translator next-intl builds.
vi.mock("next-intl/server", () => ({
  getTranslations: async ({ locale, namespace }: { locale: string; namespace: string }) =>
    createTranslator({ locale, messages: loadCatalog(locale), namespace } as never),
  setRequestLocale: () => {},
}));

type PageModule = {
  default: (props: { params: Promise<{ locale: string }> }) => Promise<React.ReactElement>;
  generateMetadata: (props: { params: Promise<{ locale: string }> }) => Promise<{
    title?: unknown;
    robots?: unknown;
    alternates?: { canonical?: string };
    description?: string;
  }>;
};

const PAGES = [
  {
    slug: "privacy",
    sections: PRIVACY_SECTIONS,
    load: () => import("@/app/[locale]/(public)/privacy/page") as Promise<PageModule>,
  },
  {
    slug: "terms",
    sections: TERMS_SECTIONS,
    load: () => import("@/app/[locale]/(public)/terms/page") as Promise<PageModule>,
  },
] as const;

const SERVER_ONLY_ROOT = resolve(process.cwd(), "src");

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function count(html: string, pattern: RegExp): number {
  return html.match(pattern)?.length ?? 0;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

async function render(page: (typeof PAGES)[number], locale: string): Promise<string> {
  const module = await page.load();
  return renderToStaticMarkup(await module.default({ params: Promise.resolve({ locale }) }));
}

afterEach(() => {
  vi.doUnmock("@/features/legal/legal-status");
  vi.resetModules();
});

describe.each(PAGES)("/$slug page (D-11)", (page) => {
  describe.each(LOCALES)("%s", (locale) => {
    const messages = flatten(loadCatalog(locale));
    const title = messages[`legal.${page.slug}.title`]!;

    it("renders one h1, the review notice and one h2 per section", async () => {
      const html = await render(page, locale);

      expect(count(html, /<h1[ >]/g)).toBe(1);
      expect(html).toContain(`>${escapeHtml(title)}</h1>`);
      expect(count(html, /role="note"/g)).toBe(1);
      expect(html).toContain(escapeHtml(messages["legal.reviewNotice"]!));
      expect(count(html, /<h2[ >]/g)).toBe(page.sections.length);
      for (const section of page.sections) {
        expect(html).toContain(
          escapeHtml(messages[`legal.${page.slug}.sections.${section.id}.title`]!),
        );
      }
    });

    it("shows the locale-formatted last-updated date and the contact placeholder", async () => {
      const html = await render(page, locale);
      const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(
        new Date("2026-11-30"),
      );

      expect(html).toContain(escapeHtml(messages["legal.updated"]!.replace("{date}", date)));
      if (page.sections.some((section) => section.contact)) {
        expect(html).toContain(escapeHtml(messages["legal.contact"]!));
      }
    });

    it("lists bullets with 24px left padding and zh uses 28px line height", async () => {
      const html = await render(page, locale);

      expect(html).toContain("list-disc");
      expect(html).toContain("pl-6");
      expect(html.includes("leading-7")).toBe(locale === "zh");
      expect(html.includes("leading-6")).toBe(locale !== "zh");
    });

    it("emits exactly one WebPage JSON-LD node and no WebSite node", async () => {
      const html = await render(page, locale);
      const blocks = [
        ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
      ].map((match) => JSON.parse(match[1]!.replace(/\\u003c/g, "<")));
      const module = await page.load();
      const metadata = await module.generateMetadata({ params: Promise.resolve({ locale }) });

      expect(blocks).toHaveLength(1);
      expect(blocks[0]["@type"]).toBe("WebPage");
      expect(blocks[0].name).toBe(title);
      expect(blocks[0].description).toBe(metadata.description);
      expect(blocks[0].description).toBe(messages[`legal.${page.slug}.description`]);
      expect(blocks[0].inLanguage).toBe(locale);
      expect(blocks[0].url).toBe(`http://localhost:3000/${locale}/${page.slug}`);
      expect(blocks[0].isPartOf).toEqual({ "@id": `http://localhost:3000/${locale}#website` });
      expect(html).not.toContain('"@type":"WebSite"');
    });

    it("is noindex, follow with its own canonical while unreviewed", async () => {
      const module = await page.load();
      const metadata = await module.generateMetadata({ params: Promise.resolve({ locale }) });

      expect(metadata.robots).toEqual({ index: false, follow: true });
      expect(metadata.alternates?.canonical).toBe(`/${locale}/${page.slug}`);
      expect(metadata.title).toBe(title);
    });

    it("drops the notice and the noindex once the copy is marked reviewed", async () => {
      vi.resetModules();
      vi.doMock("@/features/legal/legal-status", () => ({
        LEGAL_REVIEWED: true,
        LEGAL_UPDATED: "2026-11-30",
      }));

      const html = await render(page, locale);
      const module = await page.load();
      const metadata = await module.generateMetadata({ params: Promise.resolve({ locale }) });

      expect(html).not.toContain('role="note"');
      expect(metadata).not.toHaveProperty("robots");
    });
  });
});

describe("legal catalogs", () => {
  it("has every section key in every locale", () => {
    const groups: [string, readonly LegalSectionDef[]][] = [
      ["privacy", PRIVACY_SECTIONS],
      ["terms", TERMS_SECTIONS],
    ];

    for (const locale of LOCALES) {
      const messages = flatten(loadCatalog(locale));
      for (const [slug, defs] of groups) {
        for (const def of defs) {
          const base = `legal.${slug}.sections.${def.id}`;
          expect(messages[`${base}.title`], `${locale}:${base}.title`).toBeTruthy();
          expect(messages[`${base}.body`], `${locale}:${base}.body`).toBeTruthy();
          for (let item = 1; item <= def.items; item++) {
            expect(messages[`${base}.items.${item}`], `${locale}:${base}.items.${item}`).toBeTruthy();
          }
          // No stray bullet beyond the declared count.
          expect(messages[`${base}.items.${def.items + 1}`]).toBeUndefined();
          // {contact} appears exactly in the sections that declare it.
          expect(messages[`${base}.body`]!.includes("{contact}"), `${locale}:${base}`).toBe(
            Boolean(def.contact),
          );
        }
      }
    }
  });
});

describe("legal copy stays on the server (RESEARCH Pattern 9)", () => {
  it("has no client component reading the legal namespace", () => {
    const offenders = sourceFiles(SERVER_ONLY_ROOT).filter((file) => {
      const source = readFileSync(file, "utf8");
      return (
        /^\s*(["'])use client\1/.test(source) && /useTranslations\(\s*["']legal/.test(source)
      );
    });

    expect(offenders).toEqual([]);
  });

  it("uses no raw HTML in features/legal", () => {
    const offenders = sourceFiles(join(SERVER_ONLY_ROOT, "features", "legal")).filter((file) =>
      readFileSync(file, "utf8").includes("dangerouslySetInnerHTML"),
    );

    expect(offenders).toEqual([]);
  });
});
