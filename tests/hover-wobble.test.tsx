// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { FeatureGrid } from "@/features/landing/FeatureGrid";
import { WordBubble } from "@/features/illustration/WordBubble";
import { FooterLanguageLinks } from "@/features/public/FooterLanguageLinks";

// Hover and focus-visible wobble (plan 06-44, D-37, UI-SPEC G-06-3.4 M6).
vi.mock("@/i18n/navigation", () => ({ usePathname: () => "/" }));

const options = [
  { locale: "vi" as const, name: "Tiếng Việt" },
  { locale: "en" as const, name: "English" },
  { locale: "zh" as const, name: "中文" },
];
const features = ["a", "b", "c", "d", "e"].map((key) => ({ title: `Title ${key}`, body: `Body ${key}` }));

/** The class attribute of the first element in `html` whose class list matches `needle`. */
function classOf(html: string, needle: RegExp): string {
  const match = [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1]!).find((c) => needle.test(c));
  expect(match, `an element with class ${needle}`).toBeDefined();
  return match!;
}

/** Every rendered class token that plays the wobble animation. */
function wobbleTokens(html: string): string[] {
  return [...html.matchAll(/class="([^"]*)"/g)]
    .flatMap((m) => m[1]!.split(/\s+/))
    .filter((token) => token.includes("animate-wobble"));
}

const buttonHtml = (variant: Parameters<typeof Button>[0]["variant"]) =>
  renderToStaticMarkup(<Button variant={variant}>Go</Button>);

describe("Button wobble", () => {
  it("wobbles the default variant on hover and focus-visible and keeps the press nudge", () => {
    const html = buttonHtml("default");

    expect(html).toContain("motion-safe:hover:animate-wobble");
    expect(html).toContain("motion-safe:focus-visible:animate-wobble");
    expect(html).toMatch(/active:[^\s"]*translate-y-px/);
  });

  it("does not wobble the other variants", () => {
    for (const variant of ["outline", "secondary", "ghost", "destructive", "link"] as const) {
      expect(buttonHtml(variant), variant).not.toContain("animate-wobble");
    }
  });
});

describe("footer language dots", () => {
  const html = renderToStaticMarkup(<FooterLanguageLinks current="en" options={options} />);
  const anchors = [...html.matchAll(/<a\b[^>]*class="([^"]*)"/g)].map((m) => m[1]!);

  it("wobbles each dot through its link's hover and focus-visible", () => {
    expect(anchors).toHaveLength(2);
    for (const anchor of anchors) expect(anchor.split(/\s+/)).toContain("group");

    const dots = [...html.matchAll(/<span aria-hidden="true" class="([^"]*)"/g)].map((m) => m[1]!);
    expect(dots.length).toBeGreaterThanOrEqual(2);
    for (const dot of dots.filter((d) => d.includes("animate-wobble"))) {
      expect(dot).toContain("motion-safe:group-hover:animate-wobble");
      expect(dot).toContain("motion-safe:group-focus-visible:animate-wobble");
    }
    expect(html.match(/motion-safe:group-hover:animate-wobble/g)).toHaveLength(3);
    expect(html.match(/motion-safe:group-focus-visible:animate-wobble/g)).toHaveLength(3);
  });
});

describe("feature chips and word bubbles", () => {
  it("wobbles the feature icon chip on hover", () => {
    const html = renderToStaticMarkup(<FeatureGrid title="Features" features={features} />);

    const chip = classOf(html, /\bsize-12\b/);
    expect(chip).toContain("motion-safe:hover:animate-wobble");
  });

  it("wobbles the word bubble root on hover", () => {
    const html = renderToStaticMarkup(<WordBubble tint="sun" word="hello" lang="en" />);

    expect(classOf(html, /\brounded-xl\b/)).toContain("motion-safe:hover:animate-wobble");
  });
});

describe("motion safety", () => {
  it("never applies the wobble without the motion-safe prefix", () => {
    const html = [
      buttonHtml("default"),
      renderToStaticMarkup(<FooterLanguageLinks current="en" options={options} />),
      renderToStaticMarkup(<FeatureGrid title="Features" features={features} />),
      renderToStaticMarkup(<WordBubble word="hello" lang="en" />),
    ].join("");

    const tokens = wobbleTokens(html);
    expect(tokens.length).toBeGreaterThan(0);
    for (const token of tokens) expect(token, token).toMatch(/^motion-safe:/);
  });

  it("animates only the individual rotate property in the keyframe", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
    const keyframe = css.match(/@keyframes wobble\s*\{([\s\S]*?\n\})\s*\n/)?.[1] ?? "";

    expect(keyframe).toContain("rotate:");
    expect(keyframe).not.toMatch(/transform|translate|scale/);
  });
});
