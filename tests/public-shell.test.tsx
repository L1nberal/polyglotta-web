import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PublicFooter } from "@/features/public/PublicFooter";
import { PublicHeader } from "@/features/public/PublicHeader";
import { SkipLink } from "@/features/public/SkipLink";
import type { Locale } from "@/i18n/routing";
import { LOCALES, flatten, loadCatalog } from "./helpers";

// Switchable pathname: "/" is the landing page (no header auth links), anything
// else is a legal page (quick 261207-gju).
const nav = vi.hoisted(() => ({ pathname: "/privacy" }));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: vi.fn() }),
}));

afterEach(() => {
  nav.pathname = "/privacy";
});

function labelsFor(locale: string) {
  const messages = flatten(loadCatalog(locale));
  return {
    languages: LOCALES.map((code) => ({
      locale: code as Locale,
      name: messages[`onboarding.languages.${code}`],
    })),
    languageLabel: messages["publicNav.language"],
    skip: messages["publicNav.skip"],
    brand: messages["landing.title"],
    login: messages["landing.login"],
    signup: messages["landing.cta"],
    footer: {
      footerLabel: messages["publicNav.footerLabel"],
      privacy: messages["publicNav.privacy"],
      terms: messages["publicNav.terms"],
      login: messages["landing.login"],
      signup: messages["landing.cta"],
      languagesLabel: messages["publicNav.languagesLabel"],
      copyright: messages["publicNav.copyright"].replace(
        "{year}",
        String(new Date().getFullYear()),
      ),
    },
  };
}

describe("public shell", () => {
  for (const locale of LOCALES) {
    describe(locale, () => {
      const labels = labelsFor(locale);

      it("renders a skip link to #main", () => {
        const html = renderToStaticMarkup(<SkipLink label={labels.skip} />);
        expect(html).toContain('href="#main"');
        expect(html).toContain(labels.skip);
      });

      it("renders the legal-page header with brand, Log in and a hidden-on-mobile Create account", () => {
        const html = renderToStaticMarkup(
          <PublicHeader
            locale={locale}
            languageLabel={labels.languageLabel}
            languages={labels.languages}
            brand={labels.brand}
            loginLabel={labels.login}
            signupLabel={labels.signup}
          />,
        );

        expect(html).toContain(`href="/${locale}"`);
        expect(html).toContain(`href="/${locale}/sign-in"`);
        expect(html).toContain(`href="/${locale}/signup"`);
        expect(html).toContain(labels.login);
        expect(html).toContain(labels.signup);

        const signup = html.match(new RegExp(`<a[^>]*href="/${locale}/signup"[^>]*>`));
        expect(signup?.[0]).toContain("hidden sm:inline-flex");

        // Accent rule: the header holds no filled button.
        expect(html).not.toContain('data-variant="default"');
        // Not sticky or fixed (UI-SPEC A8).
        expect(html).not.toMatch(/\b(sticky|fixed)\b/);
        expect(html).toContain("h-14");
        expect(html).toContain('data-slot="select-trigger"');
      });

      for (const pathname of ["/privacy", "/terms"]) {
        it(`keeps both auth links in the header on ${pathname}`, () => {
          nav.pathname = pathname;
          const html = renderToStaticMarkup(
            <PublicHeader
              locale={locale}
              languageLabel={labels.languageLabel}
              languages={labels.languages}
              brand={labels.brand}
              loginLabel={labels.login}
              signupLabel={labels.signup}
            />,
          );
          expect(html).toContain(`href="/${locale}/sign-in"`);
          expect(html).toContain(`href="/${locale}/signup"`);
        });
      }

      it("omits the auth links from the landing header but keeps brand and language select", () => {
        nav.pathname = "/";
        const html = renderToStaticMarkup(
          <PublicHeader
            locale={locale}
            languageLabel={labels.languageLabel}
            languages={labels.languages}
            brand={labels.brand}
            loginLabel={labels.login}
            signupLabel={labels.signup}
          />,
        );

        expect(html).toContain(`href="/${locale}"`);
        expect(html).toContain('data-slot="select-trigger"');
        expect(html).toContain(`<span class="max-[359px]:sr-only">${labels.brand}</span>`);
        expect(html).not.toContain(`href="/${locale}/sign-in"`);
        expect(html).not.toContain(`href="/${locale}/signup"`);
        expect(html).not.toContain('data-variant="default"');
      });

      it("serves the current autonym in the trigger and layers the header above decorations", () => {
        const html = renderToStaticMarkup(
          <PublicHeader
            locale={locale}
            languageLabel={labels.languageLabel}
            languages={labels.languages}
            brand={labels.brand}
            loginLabel={labels.login}
            signupLabel={labels.signup}
          />,
        );

        // Explicit SelectValue children: the autonym is in the server HTML.
        const current = labels.languages.find((language) => language.locale === locale)!;
        const trigger = html.match(/<button[^>]*data-slot="select-trigger"[^>]*>(.*?)<\/button>/);
        expect(trigger?.[1]).toContain(`<span lang="${locale}">${current.name}</span>`);

        const root = /<header[^>]*class="([^"]*)"/.exec(html)?.[1]?.split(/\s+/) ?? [];
        expect(root).toContain("relative");
        expect(root).toContain("z-30");
        expect(html).toMatch(/<header[^>]*>\s*<div[^>]*class="[^"]*\bmax-w-6xl\b/);

        const wordmark = html.match(/<span class="max-\[359px\]:sr-only">([^<]*)<\/span>/);
        expect(wordmark?.[1]).toBe(labels.brand);
      });

      it("renders the footer nav, legal links and copyright", () => {
        const html = renderToStaticMarkup(<PublicFooter locale={locale} labels={labels.footer} languages={labels.languages} />);

        expect(html).toContain(`<nav aria-label="${labels.footer.footerLabel}"`);
        for (const path of ["privacy", "terms", "sign-in", "signup"]) {
          expect(html, path).toContain(`href="/${locale}/${path}"`);
        }
        expect(html).toContain(labels.footer.languagesLabel);
        expect(html).toContain(`© ${new Date().getFullYear()} Polyglot`);
      });
    });
  }

  it("composes the layout as skip link, header, main#main, footer", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/app/[locale]/(public)/layout.tsx"),
      "utf8",
    );
    const skip = source.indexOf("<SkipLink");
    const header = source.indexOf("<PublicHeader");
    const main = source.indexOf('id="main"');
    const footer = source.indexOf("<PublicFooter");

    expect(skip).toBeGreaterThan(-1);
    expect(skip).toBeLessThan(header);
    expect(header).toBeLessThan(main);
    expect(main).toBeLessThan(footer);
  });
});
