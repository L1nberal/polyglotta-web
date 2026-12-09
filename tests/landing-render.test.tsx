// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Hero } from "@/features/landing/Hero";
import { FeatureGrid } from "@/features/landing/FeatureGrid";
import { HeroDemo } from "@/features/landing/HeroDemo";
import { HowItWorks } from "@/features/landing/HowItWorks";
import { LOCALES, flatten, loadCatalog } from "./helpers";

const CTA: Record<(typeof LOCALES)[number], string> = {
  en: "Create account",
  vi: "Tạo tài khoản",
  zh: "创建账号",
};

describe("landing hero", () => {
  for (const locale of LOCALES) {
    it(`renders one h1, one filled Create account button and a Log in link in ${locale}`, () => {
      const messages = flatten(loadCatalog(locale));
      const html = renderToStaticMarkup(
        <Hero
          locale={locale}
          title={messages["landing.hero.title"]}
          tagline={messages["landing.tagline"]}
          ctaLabel={messages["landing.cta"]}
          loginLabel={messages["landing.login"]}
        />,
      );

      expect(html.match(/<h1[ >]/g)).toHaveLength(1);
      // The title is split into word spans (D-22): compare the h1 text, not an HTML substring.
      expect(parse(html).querySelector("h1")?.textContent).toBe(messages["landing.hero.title"]);
      expect(html).toContain(messages["landing.tagline"]);

      const filled = html.match(/<a[^>]*data-variant="default"[^>]*>[^<]*<\/a>/g) ?? [];
      expect(filled).toHaveLength(1);
      expect(filled[0]).toContain(`href="/${locale}/signup"`);
      expect(filled[0]).toContain(`>${messages["landing.cta"]}<`);

      const link = html.match(/<a[^>]*data-variant="link"[^>]*>[^<]*<\/a>/g) ?? [];
      expect(link).toHaveLength(1);
      expect(link[0]).toContain(`href="/${locale}/sign-in"`);
      expect(link[0]).toContain(`>${messages["landing.login"]}<`);
    });

    it(`names the split h1 by aria-label and splits it by ${locale === "vi" ? "word" : "code point"} in ${locale} (G-06-3 M2)`, () => {
      const messages = flatten(loadCatalog(locale));
      const title = messages["landing.hero.title"];
      const h1 = parse(
        renderToStaticMarkup(
          <Hero
            locale={locale}
            title={title}
            tagline={messages["landing.tagline"]}
            ctaLabel={messages["landing.cta"]}
            loginLabel={messages["landing.login"]}
          />,
        ),
      ).querySelector("h1")!;

      expect(h1.getAttribute("aria-label")).toBe(title);
      expect(h1.textContent).toBe(title);

      const chars = Array.from(h1.querySelectorAll("[data-hero-char]"));
      if (locale === "vi") {
        expect(chars).toHaveLength(0);
        const words = title.split(/\s+/).filter((word) => word.length > 0);
        expect(h1.querySelectorAll("[data-hero-word]")).toHaveLength(words.length);
      } else {
        const codePoints = Array.from(title).filter((char) => !/\s/.test(char));
        expect(chars).toHaveLength(codePoints.length);
        expect(chars.map((char) => char.textContent)).toEqual(codePoints);
        for (const char of chars) {
          expect(char.getAttribute("aria-hidden")).toBe("true");
          expect(char.getAttribute("class")).toBe("inline-block");
        }
      }
    });

    it(`words the primary call to action as Create account in ${locale} (D-03)`, () => {
      expect(flatten(loadCatalog(locale))["landing.cta"]).toBe(CTA[locale]);
    });
  }

  it("renders the aside slot when given", () => {
    const html = renderToStaticMarkup(
      <Hero
        locale="en"
        title="t"
        tagline="g"
        ctaLabel="c"
        loginLabel="l"
        aside={<div data-testid="demo" />}
      />,
    );
    expect(html).toContain('data-testid="demo"');
  });
});

function parse(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
}

function renderDemo(locale: (typeof LOCALES)[number]) {
  const messages = flatten(loadCatalog(locale));
  const html = renderToStaticMarkup(
    <HeroDemo
      locale={locale}
      labels={{
        alt: messages["landing.demo.alt"],
        passageLabel: messages["landing.demo.passageLabel"],
        saved: messages["landing.demo.saved"],
        pause: messages["landing.demo.pause"],
        play: messages["landing.demo.play"],
      }}
    />,
  );
  return { messages, html, root: parse(html) };
}

describe("landing hero demo", () => {
  for (const locale of LOCALES) {
    describe(locale, () => {
      const { messages, root } = renderDemo(locale);

      it("is one labelled image holding nothing interactive", () => {
        const images = root.querySelectorAll('[role="img"]');
        expect(images).toHaveLength(1);
        expect(images[0].getAttribute("aria-label")).toBe(messages["landing.demo.alt"]);
        expect(images[0].querySelectorAll("a, button, [tabindex]")).toHaveLength(0);
        expect(images[0].querySelector('[aria-hidden="true"]')).not.toBeNull();
      });

      it("shows the final frame: three underlines, one selected word, a Saved card", () => {
        expect(root.querySelectorAll("[data-demo-underline]")).toHaveLength(3);
        expect(root.querySelectorAll("[data-demo-word]")).toHaveLength(3);
        expect(root.querySelectorAll("[data-demo-selected]")).toHaveLength(1);
        expect(root.querySelector("[data-demo-card]")?.textContent).toContain(
          messages["landing.demo.saved"],
        );
        expect(root.querySelector("[data-demo-saved]")?.textContent).toBe(
          messages["landing.demo.saved"],
        );
        expect(root.querySelector("[data-demo-scanline]")?.className).toContain("opacity-0");
      });

      it("keeps the passage text in the DOM with the right language and line height", () => {
        const passage = root.querySelector("[data-demo-mock] p");
        expect(passage?.getAttribute("lang")).toBe(locale === "en" ? "zh" : "en");
        expect(passage?.className.includes("leading-7")).toBe(locale === "en");
        expect(passage?.textContent).toBe(
          locale === "en"
            ? "我每天早上喝一杯咖啡，然后去公园散步。"
            : "Every morning I drink a cup of coffee, then take a walk in the park.",
        );
      });

      it("reserves 300px and keeps the pause toggle outside the image, disabled and motion-hidden", () => {
        const frame = root.querySelector("[data-demo-root]");
        expect(frame?.className.split(/\s+/)).toContain("min-h-75");

        const toggle = root.querySelector("[data-demo-toggle]");
        expect(toggle).not.toBeNull();
        expect(toggle?.hasAttribute("disabled")).toBe(true);
        expect(toggle?.className).toContain("motion-reduce:hidden");
        expect(toggle?.className).toContain("invisible");
        expect(toggle?.getAttribute("aria-label")).toBe(messages["landing.demo.pause"]);
        expect(toggle?.getAttribute("data-label-play")).toBe(messages["landing.demo.play"]);
        expect(root.querySelector('[role="img"]')?.contains(toggle)).toBe(false);
      });
    });
  }

  it("keeps the levels-off look: no landing file uses CEFR or level code", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
      });
    for (const file of walk(resolve(process.cwd(), "src/features/landing"))) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/CefrBadge|CefrLegend|analysis\/levels/);
    }
  });
});

const STEP_KEYS = ["step1", "step2", "step3"];
const FEATURE_KEYS = ["meanings", "youtube", "collections", "srs", "languages"];

function renderLanding(locale: (typeof LOCALES)[number]) {
  const messages = flatten(loadCatalog(locale));
  const html = renderToStaticMarkup(
    <>
      <Hero
        locale={locale}
        title={messages["landing.hero.title"]}
        tagline={messages["landing.tagline"]}
        ctaLabel={messages["landing.cta"]}
        loginLabel={messages["landing.login"]}
        aside={
          <HeroDemo
            locale={locale}
            labels={{
              alt: messages["landing.demo.alt"],
              passageLabel: messages["landing.demo.passageLabel"],
              saved: messages["landing.demo.saved"],
              pause: messages["landing.demo.pause"],
              play: messages["landing.demo.play"],
            }}
          />
        }
      />
      <HowItWorks
        title={messages["landing.how.title"]}
        steps={STEP_KEYS.map((key) => ({
          title: messages[`landing.how.${key}.title`],
          body: messages[`landing.how.${key}.body`],
        }))}
      />
      <FeatureGrid
        title={messages["landing.features.title"]}
        features={FEATURE_KEYS.map((key) => ({
          title: messages[`landing.features.${key}.title`],
          body: messages[`landing.features.${key}.body`],
        }))}
      />
    </>,
  );
  return { messages, root: parse(html) };
}

describe("landing story sections", () => {
  for (const locale of LOCALES) {
    describe(locale, () => {
      const { messages, root } = renderLanding(locale);

      it("has one h1 and two h2 section titles", () => {
        expect(root.querySelectorAll("h1")).toHaveLength(1);
        const h2 = [...root.querySelectorAll("h2")].map((node) => node.textContent);
        expect(h2).toEqual([messages["landing.how.title"], messages["landing.features.title"]]);
      });

      it("lists three steps in an ordered list with h3 titles", () => {
        const lists = root.querySelectorAll("ol");
        expect(lists).toHaveLength(1);
        const items = lists[0].querySelectorAll("li");
        expect(items).toHaveLength(3);
        expect([...items].map((item) => item.querySelector("h3")?.textContent)).toEqual(
          STEP_KEYS.map((key) => messages[`landing.how.${key}.title`]),
        );
      });

      it("shows five feature cards in the fixed order with the grid spans", () => {
        const grid = root.querySelector(".lg\\:grid-cols-6");
        expect(grid).not.toBeNull();
        const cards = [...(grid?.children ?? [])];
        expect(cards).toHaveLength(5);
        expect(cards.map((card) => card.querySelector("h3")?.textContent)).toEqual(
          FEATURE_KEYS.map((key) => messages[`landing.features.${key}.title`]),
        );
        expect(cards.filter((card) => card.classList.contains("lg:col-span-2"))).toHaveLength(3);
        expect(cards.filter((card) => card.classList.contains("lg:col-span-3"))).toHaveLength(2);
        expect(cards[4].classList.contains("sm:col-span-2")).toBe(true);
        expect(grid?.querySelectorAll("a, button")).toHaveLength(0);
      });

      it("has one signup link (the hero) and no FAQ", () => {
        const links = [...root.querySelectorAll("a")].filter(
          (link) => link.getAttribute("href") === `/${locale}/signup`,
        );
        expect(links).toHaveLength(1);
        expect(root.textContent).not.toContain("FAQ");
      });
    });
  }
});
