// @vitest-environment node
import { createTranslator } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LOGO_GEOMETRY } from "@/features/illustration/LogoMark";
import { renderOgImage } from "@/features/og/render-og";
import { PublicFooter } from "@/features/public/PublicFooter";
import { PublicHeader } from "@/features/public/PublicHeader";
import { SkipLink } from "@/features/public/SkipLink";
import type { Locale } from "@/i18n/routing";
import { LOCALES, flatten, loadCatalog, renderLocalized } from "./helpers";

// Public chrome, legal pages and share image refresh (plan 06-17, D-21).
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace: vi.fn() }),
}));

// The legal pages read their copy with getTranslations; serve the real catalogs.
vi.mock("next-intl/server", () => ({
  getTranslations: async ({ locale, namespace }: { locale: string; namespace: string }) =>
    createTranslator({ locale, messages: loadCatalog(locale), namespace } as never),
  setRequestLocale: () => {},
}));

// Capture the share-image element tree while still rendering the real PNG.
const ogElements = vi.hoisted(() => [] as unknown[]);
vi.mock("next/og", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/og")>();
  class SpyImageResponse extends actual.ImageResponse {
    constructor(...args: ConstructorParameters<typeof actual.ImageResponse>) {
      ogElements.push(args[0]);
      super(...args);
    }
  }
  return { ...actual, ImageResponse: SpyImageResponse };
});

function labelsFor(locale: string) {
  const messages = flatten(loadCatalog(locale));
  return {
    languages: LOCALES.map((code) => ({
      locale: code as Locale,
      name: messages[`onboarding.languages.${code}`]!,
    })),
    languageLabel: messages["publicNav.language"]!,
    skip: messages["publicNav.skip"]!,
    brand: messages["landing.title"]!,
    login: messages["landing.login"]!,
    signup: messages["landing.cta"]!,
    footer: {
      footerLabel: messages["publicNav.footerLabel"]!,
      privacy: messages["publicNav.privacy"]!,
      terms: messages["publicNav.terms"]!,
      login: messages["landing.login"]!,
      signup: messages["landing.cta"]!,
      languagesLabel: messages["publicNav.languagesLabel"]!,
      copyright: messages["publicNav.copyright"]!.replace(
        "{year}",
        String(new Date().getFullYear()),
      ),
    },
  };
}

/** Opening tags of every element carrying the given class fragment. */
function tagsWith(html: string, fragment: string): string[] {
  return html.match(/<[a-z][^>]*>/g)?.filter((tag) => tag.includes(fragment)) ?? [];
}

describe.each(LOCALES)("public chrome refresh (%s)", (locale) => {
  const labels = labelsFor(locale);

  const header = () =>
    renderLocalized(
      locale,
      <PublicHeader
        locale={locale}
        languageLabel={labels.languageLabel}
        languages={labels.languages}
        brand={labels.brand}
        loginLabel={labels.login}
        signupLabel={labels.signup}
      />,
    );
  const footer = () =>
    renderLocalized(
      locale,
      <PublicFooter locale={locale} labels={labels.footer} languages={labels.languages} />,
    );

  it("header is one ice 56px row with no bottom border and no filled button", () => {
    const html = header();

    expect(html).toContain("h-14");
    expect(html).toContain("bg-background");
    expect(html).not.toContain("border-b");
    expect(html).not.toContain('data-variant="default"');
    expect(html).not.toMatch(/\b(sticky|fixed)\b/);
  });

  it("brand link holds one mascot svg and the brand text", () => {
    const html = header();
    const brand = html.match(new RegExp(`<a[^>]*href="/${locale}"[^>]*>(.*?)</a>`));

    expect(brand?.[1]?.match(/<svg/g)).toHaveLength(1);
    expect(brand?.[1]).toContain(labels.brand);
  });

  it("language select is rounded-lg with the 80% ring", () => {
    const html = header();
    const select = tagsWith(html, 'data-slot="select-trigger"')[0]!;

    expect(select).toContain("rounded-lg");
    expect(select).not.toContain("rounded-full");
    expect(select).toContain("ring-ring/80");
    expect(select).not.toContain("ring-ring/50");
    expect(select).toMatch(/\saria-label="[^"]+"/);
    // Content-sized: no fixed width class (the retired cap was w-28).
    expect(select).not.toContain("w-28");
    const widths = (/class="([^"]*)"/.exec(select)?.[1] ?? "")
      .split(/\s+/)
      .filter((token) => /(^|:)w-/.test(token));
    expect(widths).toEqual(["w-auto"]);
  });

  it("footer sits on the teal band under one aria-hidden wave", () => {
    const html = footer();

    expect(html).toContain("bg-band-teal");
    expect(html.match(/<svg/g)).toHaveLength(1);
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"[^>]*data-wave-band="band-teal"/);
    expect(html).toContain("gap-8");
    expect(html).toContain("text-foreground");
    expect(html).toContain("text-muted-foreground");
  });

  it("each language gets an aria-hidden tint dot before its autonym (vi sun, en teal, zh violet)", () => {
    const html = footer();
    const dots = [
      ...html.matchAll(/<span aria-hidden="true" class="([^"]*)"><\/span>([^<]+)</g),
    ].map((match) => ({ cls: match[1]!, name: match[2]! }));

    expect(dots).toHaveLength(3);
    expect(dots.map((dot) => dot.name)).toEqual(labels.languages.map((option) => option.name));
    expect(dots[0]!.cls).toContain("bg-sun");
    expect(dots[1]!.cls).toContain("bg-teal");
    expect(dots[2]!.cls).toContain("bg-violet");
    for (const dot of dots) expect(dot.cls).toContain("size-2");
  });

  it("the current locale is plain text and the others are hreflang links", () => {
    const html = footer();

    expect(html).toContain('aria-current="page"');
    expect(html.match(/hrefLang="/gi)).toHaveLength(2);
  });

  it("skip link, footer links and language links use the 80% ring only", () => {
    const skip = renderLocalized(locale, <SkipLink label={labels.skip} />);
    const html = footer();

    expect(skip).toContain("ring-ring/80");
    expect(skip).not.toContain("ring-ring/50");
    expect(skip).toContain("bg-primary");
    expect(skip).toContain("text-primary-foreground");
    expect(skip).toContain("rounded-lg");
    expect(skip).not.toContain("rounded-full");

    const links = html.match(/<a [^>]*>/g) ?? [];
    expect(links.length).toBeGreaterThanOrEqual(6);
    for (const link of links) {
      expect(link).toContain("ring-ring/80");
      expect(link).not.toContain("ring-ring/50");
    }
  });
});

type PageModule = {
  default: (props: { params: Promise<{ locale: string }> }) => Promise<React.ReactElement>;
};

const LEGAL_PAGES = [
  { slug: "privacy", load: () => import("@/app/[locale]/(public)/privacy/page") as Promise<PageModule> },
  { slug: "terms", load: () => import("@/app/[locale]/(public)/terms/page") as Promise<PageModule> },
] as const;

describe.each(LEGAL_PAGES)("/$slug legal refresh", (page) => {
  describe.each(LOCALES)("%s", (locale) => {
    it("has the sky band with one blob, the rounded white card and the sunny notice", async () => {
      const module = await page.load();
      const html = renderToStaticMarkup(
        await module.default({ params: Promise.resolve({ locale }) }),
      );

      const band = html.match(/<header class="[^"]*bg-band-sky[^"]*">(.*?)<\/header>/)?.[1];
      expect(band).toBeTruthy();
      expect(band!.match(/<svg/g)).toHaveLength(1);
      expect(band).toMatch(/<svg[^>]*aria-hidden="true"/);
      expect(band).toContain("<h1");
      expect(band).toContain("font-heading");

      expect(html).toMatch(/<div class="[^"]*rounded-2xl[^"]*bg-card[^"]*p-6[^"]*sm:p-8[^"]*"/);
      // White is only 1.07:1 from the ice page (G-06-3.1), so the card keeps a ring and a soft shadow.
      expect(html).toMatch(/<div class="[^"]*bg-card[^"]*shadow-\(--shadow-soft\)[^"]*ring-1 ring-border[^"]*"/);
      expect(html).toContain("max-w-3xl");

      const notice = html.match(/<div role="note" class="([^"]*)"/)?.[1];
      expect(notice).toContain("bg-sun-tint");
      expect(notice).toContain("border-sun");
      expect(notice).toContain("text-foreground");
      expect(html.match(/role="note"/g)).toHaveLength(1);
    });
  });
});

type OgNode = { type?: unknown; props?: Record<string, unknown> };

/** Expands function components (Circle, OgMark) so the tree holds only host elements, as Satori sees them. */
function expandOg(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(expandOg);
  if (!node || typeof node !== "object") return node;
  const element = node as OgNode;
  if (typeof element.type === "function") {
    return expandOg((element.type as (props: unknown) => unknown)(element.props ?? {}));
  }
  const { children, ...rest } = element.props ?? {};
  return { type: element.type, props: { ...rest, children: expandOg(children) } };
}

function findOg(node: unknown, type: string, found: OgNode[] = []): OgNode[] {
  if (Array.isArray(node)) {
    for (const child of node) findOg(child, type, found);
  } else if (node && typeof node === "object") {
    const element = node as OgNode;
    if (element.type === type) found.push(element);
    findOg(element.props?.children, type, found);
  }
  return found;
}

describe("share image refresh", () => {
  for (const locale of LOCALES) {
    it(`renders a PNG on the ice canvas with the three pill tints (${locale})`, async () => {
      ogElements.length = 0;
      const response = await renderOgImage(locale);
      const bytes = new Uint8Array(await response.arrayBuffer());

      expect(bytes.length).toBeGreaterThan(10_000);
      expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);

      const tree = JSON.stringify(expandOg(ogElements[0]));
      // D-34: the ice palette (canvas, ink, muted, indigo mark and scan line, circles).
      for (const color of ["#F5F7FF", "#1E2147", "#555B80", "#2F27CE", "#DDDEF9"]) {
        expect(tree).toContain(color);
      }
      for (const tint of ["#FFF0C2", "#D6F2EE", "#EAE3FF"]) expect(tree).toContain(tint);
      // The cream and coral palette is retired.
      for (const retired of ["#FFF8EE", "#2A1F17", "#6B5646", "#FFE2D9", "#C4391F"]) {
        expect(tree).not.toContain(retired);
      }
    });

    it(`draws the 64px P-bubble mark from LOGO_GEOMETRY before the wordmark (${locale})`, async () => {
      ogElements.length = 0;
      await renderOgImage(locale);
      const expanded = expandOg(ogElements[0]);

      const svgs = findOg(expanded, "svg");
      expect(svgs).toHaveLength(1);
      const svg = svgs[0]!;
      expect(svg.props?.width).toBe(64);
      expect(svg.props?.height).toBe(64);
      expect(svg.props?.viewBox).toBe(LOGO_GEOMETRY.viewBox);

      const rects = findOg(svg, "rect");
      expect(rects).toHaveLength(1);
      expect(rects[0]!.props?.rx).toBe(LOGO_GEOMETRY.tileRadius);
      const paths = findOg(svg, "path");
      expect(paths).toHaveLength(1);
      expect(paths[0]!.props?.d).toBe(LOGO_GEOMETRY.letter);
      expect(findOg(svg, "circle")).toHaveLength(2);

      // The brand row: the svg mark comes first, then the Polyglot wordmark.
      const tree = JSON.stringify(expanded);
      expect(tree.indexOf('"svg"')).toBeGreaterThan(-1);
      expect(tree.indexOf('"svg"')).toBeLessThan(tree.indexOf("Polyglot"));
    });
  }
});
