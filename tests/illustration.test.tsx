import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PublicHeader } from "@/features/public/PublicHeader";
import type { Locale } from "@/i18n/routing";

// The brand test renders the header as on a legal page, so the 320px
// tight-padding assertion (px-2 sm:px-4) still covers the auth links.
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/privacy",
  useRouter: () => ({ replace: vi.fn() }),
}));

/**
 * Folder-wide rules for the shared illustration kit (UI-SPEC "Illustration
 * system", threat T-06-34): every component in src/features/illustration is
 * decorative, server-safe and text-free (WordBubble is the only exception).
 * The test walks the folder, so it also covers components added by later plans.
 */
const DIR = resolve(process.cwd(), "src/features/illustration");
const files = readdirSync(DIR).filter((f) => /\.tsx?$/.test(f));
const tsxFiles = files.filter((f) => f.endsWith(".tsx"));

type Illustration = { file: string; name: string; Component: ComponentType<Record<string, unknown>> };

async function loadComponents(): Promise<Illustration[]> {
  const found: Illustration[] = [];
  for (const file of tsxFiles) {
    const mod = (await import(/* @vite-ignore */ resolve(DIR, file))) as Record<string, unknown>;
    for (const [name, value] of Object.entries(mod)) {
      if (/^[A-Z]/.test(name) && typeof value === "function") {
        found.push({ file, name, Component: value as Illustration["Component"] });
      }
    }
  }
  return found;
}

const components = await loadComponents();

function rootTag(markup: string): string {
  const match = markup.match(/^<[^>]+>/);
  if (!match) throw new Error(`markup does not start with an element: ${markup.slice(0, 40)}`);
  return match[0];
}

function textOf(markup: string): string {
  return markup.replace(/<[^>]*>/g, "").trim();
}

function assertDecorative(markup: string, label: string) {
  const root = rootTag(markup);
  expect(root, `${label} root aria-hidden`).toContain('aria-hidden="true"');
  expect(root, `${label} root pointer-events-none`).toContain("pointer-events-none");
  expect(
    /\bwidth="\d+"/.test(root) && /\bheight="\d+"/.test(root) ? true : /\bh-/.test(root),
    `${label} root has an explicit size`,
  ).toBe(true);
  for (const svg of markup.match(/<svg\b[^>]*>/g) ?? []) {
    expect(svg, `${label} svg focusable`).toContain('focusable="false"');
  }
  expect(markup, `${label} has no role="img"`).not.toMatch(/role="img"/);
  expect(markup, `${label} has no title element`).not.toContain("<title");
  expect(markup, `${label} has no raster or external fetch`).not.toMatch(/<image\b|<img\b|https?:\/\//);
}

describe("illustration kit", () => {
  it("finds the kit components", () => {
    const names = components.map((c) => c.name);
    expect(names).toContain("Mascot");
  });

  it("imports no GSAP, landing or motion code", () => {
    for (const file of files) {
      const source = readFileSync(resolve(DIR, file), "utf8");
      const imports = source.match(/^\s*(?:import|export)\b[^;]*?from\s+["'][^"']+["']|import\(\s*["'][^"']+["']\s*\)/gm) ?? [];
      for (const line of imports) {
        expect(line, `${file}: ${line}`).not.toMatch(/gsap|@gsap\/react|features\/landing|features\/motion/);
      }
    }
  });

  for (const { file, name, Component } of components) {
    describe(`${name} (${file})`, () => {
      it("renders decorative-only with default props", () => {
        const markup = renderToStaticMarkup(<Component />);
        assertDecorative(markup, name);
        if (name !== "WordBubble") {
          expect(textOf(markup), `${name} is text-free`).toBe("");
        }
      });
    });
  }

  describe("Mascot", () => {
    const Mascot = components.find((c) => c.name === "Mascot")?.Component as ComponentType<{
      mood?: string;
      size?: number;
      className?: string;
    }>;

    const MOODS = ["hello", "cheer", "think"] as const;
    const PARTS = [
      "body",
      "eye-l",
      "eye-r",
      "pupil-l",
      "pupil-r",
      "brow-l",
      "brow-r",
      "mouth-smile",
      "mouth-open",
      "mouth-grin",
      "cheek-l",
      "cheek-r",
    ] as const;
    const BODY_D = "M14 6H50A10 10 0 0 1 60 16V36A10 10 0 0 1 50 46H28L14 59V46A10 10 0 0 1 4 36V16A10 10 0 0 1 14 6Z";

    /** Every element tag carrying the given data-mascot-part. */
    function partTags(markup: string, part: string): string[] {
      return markup.match(new RegExp(`<[a-z]+\\b[^>]*\\bdata-mascot-part="${part}"[^>]*>`, "g")) ?? [];
    }
    function classesIn(tag: string): string[] {
      return (/\bclass="([^"]*)"/.exec(tag)?.[1] ?? "").split(/\s+/).filter(Boolean);
    }

    for (const mood of MOODS) {
      for (const size of [24, 48, 64, 96, 112, 128]) {
        it(`${mood} at ${size}px`, () => {
          const markup = renderToStaticMarkup(<Mascot mood={mood} size={size} />);
          assertDecorative(markup, `Mascot ${mood} ${size}`);
          expect(rootTag(markup)).toContain(`width="${size}"`);
          expect(rootTag(markup)).toContain(`height="${size}"`);
          expect(rootTag(markup)).toContain('viewBox="0 0 64 64"');
          expect(rootTag(markup)).toContain(`data-mascot-mood="${mood}"`);
          expect(textOf(markup)).toBe("");
        });
      }

      it(`renders each of the twelve hooked parts exactly once (${mood}, D-36)`, () => {
        const markup = renderToStaticMarkup(<Mascot mood={mood} />);
        for (const part of PARTS) {
          expect(partTags(markup, part), `${mood} ${part}`).toHaveLength(1);
        }
        expect(markup.match(/data-mascot-part="/g)).toHaveLength(PARTS.length);
      });

      it(`draws the indigo bubble body first, sibling of the mark, with no coral (${mood}, D-36)`, () => {
        const markup = renderToStaticMarkup(<Mascot mood={mood} />);
        const firstShape = markup.match(/<(?:path|circle|ellipse)\b[^>]*>/)?.[0] ?? "";
        expect(firstShape, "the first shape is the body").toContain('data-mascot-part="body"');
        const body = partTags(markup, "body")[0]!;
        expect(body.startsWith("<path")).toBe(true);
        expect(body).toContain(`d="${BODY_D}"`);
        expect(classesIn(body)).toContain("fill-primary");
        expect(markup).not.toMatch(/coral/);
      });

      it(`colours the face parts with tokens (${mood})`, () => {
        const markup = renderToStaticMarkup(<Mascot mood={mood} />);
        for (const part of ["eye-l", "eye-r"]) {
          const tag = partTags(markup, part)[0]!;
          expect(tag.startsWith("<circle")).toBe(true);
          expect(tag).toContain('r="7.5"');
          expect(classesIn(tag), part).toContain("fill-primary-foreground");
        }
        for (const part of ["pupil-l", "pupil-r"]) {
          const tag = partTags(markup, part)[0]!;
          expect(tag).toContain('r="3.4"');
          expect(classesIn(tag), part).toContain("fill-foreground");
        }
        for (const part of ["cheek-l", "cheek-r"]) {
          const tag = partTags(markup, part)[0]!;
          expect(tag).toContain('r="3.2"');
          expect(classesIn(tag), part).toContain("fill-sun");
        }
        for (const part of ["brow-l", "brow-r", "mouth-smile"]) {
          const tag = partTags(markup, part)[0]!;
          expect(classesIn(tag), part).toContain("stroke-primary-foreground");
          expect(classesIn(tag), part).toContain("fill-none");
        }
        expect(partTags(markup, "mouth-open")[0]!.startsWith("<ellipse")).toBe(true);
        for (const part of ["mouth-open", "mouth-grin"]) {
          expect(classesIn(partTags(markup, part)[0]!), part).toContain("fill-primary-foreground");
        }
      });
    }

    it("shows only the smile at hello: mouth-open and mouth-grin are opacity-0", () => {
      const markup = renderToStaticMarkup(<Mascot mood="hello" />);
      expect(classesIn(partTags(markup, "mouth-open")[0]!)).toContain("opacity-0");
      expect(classesIn(partTags(markup, "mouth-grin")[0]!)).toContain("opacity-0");
      expect(classesIn(partTags(markup, "mouth-smile")[0]!)).not.toContain("opacity-0");
    });

    it("shows the grin at cheer and the smile at think; the other mouths are opacity-0", () => {
      const cheer = renderToStaticMarkup(<Mascot mood="cheer" />);
      expect(classesIn(partTags(cheer, "mouth-grin")[0]!)).not.toContain("opacity-0");
      expect(classesIn(partTags(cheer, "mouth-smile")[0]!)).toContain("opacity-0");
      expect(classesIn(partTags(cheer, "mouth-open")[0]!)).toContain("opacity-0");
      const think = renderToStaticMarkup(<Mascot mood="think" />);
      expect(classesIn(partTags(think, "mouth-smile")[0]!)).not.toContain("opacity-0");
      expect(classesIn(partTags(think, "mouth-open")[0]!)).toContain("opacity-0");
      expect(classesIn(partTags(think, "mouth-grin")[0]!)).toContain("opacity-0");
    });

    it("gives every part a fill-box origin and the stroked parts round caps in globals.css", () => {
      const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8").replace(/\s+/g, " ");
      expect(css).toContain("[data-mascot-part] { transform-box: fill-box; transform-origin: center; }");
      expect(css).toContain('[data-mascot-part="body"] { transform-origin: 50% 100%; }');
      expect(css).toContain(
        '[data-mascot-part^="brow-"], [data-mascot-part="mouth-smile"] { stroke-linecap: round; stroke-width: 2.5px; }',
      );
      expect(css).toContain('[data-mascot-part="mouth-smile"] { stroke-width: 2.8px; }');
    });

    it("draws a different face for each mood", () => {
      const faces = MOODS.map((mood) => renderToStaticMarkup(<Mascot mood={mood} />));
      expect(new Set(faces).size).toBe(3);
    });

    it("accepts a className for later motion", () => {
      const markup = renderToStaticMarkup(<Mascot className="motion-safe:animate-mascot-wiggle" />);
      expect(rootTag(markup)).toContain("motion-safe:animate-mascot-wiggle");
    });
  });

  describe("WaveDivider", () => {
    const WaveDivider = components.find((c) => c.name === "WaveDivider")?.Component as ComponentType<{
      band?: string;
      flip?: boolean;
    }>;

    for (const band of ["band-sky", "band-teal", "band-violet"]) {
      it(`fills with ${band} at 48px high`, () => {
        const markup = renderToStaticMarkup(<WaveDivider band={band} />);
        assertDecorative(markup, `WaveDivider ${band}`);
        expect(markup).toContain(`fill-${band}`);
        expect(rootTag(markup)).toContain('height="48"');
        expect(rootTag(markup)).toContain('preserveAspectRatio="none"');
        expect(textOf(markup)).toBe("");
      });
    }

    it("can be flipped", () => {
      expect(rootTag(renderToStaticMarkup(<WaveDivider flip />))).toContain("-scale-y-100");
    });
  });

  describe("CardFan", () => {
    const CardFan = components.find((c) => c.name === "CardFan")?.Component as ComponentType;

    it("renders three tweenable cards in a 192 x 128 box", () => {
      const markup = renderToStaticMarkup(<CardFan />);
      expect(markup.match(/data-fan-card/g)?.length).toBe(3);
      expect(rootTag(markup)).toContain('width="192"');
      expect(rootTag(markup)).toContain('height="128"');
      expect(markup).toContain("fill-coral");
      expect(markup).toContain("fill-teal");
      expect(textOf(markup)).toBe("");
    });
  });

  describe("public header brand", () => {
    for (const locale of ["en", "vi", "zh"] as const) {
      it(`holds one decorative 28px logo mark svg inside the brand link (${locale})`, () => {
        const html = renderToStaticMarkup(
          <PublicHeader
            locale={locale as Locale}
            brand="Polyglot"
            loginLabel="Log in"
            signupLabel="Create account"
            languageLabel="Language"
            languages={[{ locale: locale as Locale, name: "Name" }]}
          />,
        );
        const brand = html.match(new RegExp(`<a[^>]*href="/${locale}"[^>]*>(.*?)</a>`));
        expect(brand).not.toBeNull();
        const inner = brand?.[1] ?? "";
        expect(inner.match(/<svg\b/g)?.length).toBe(1);
        expect(inner).toContain('aria-hidden="true"');
        expect(textOf(inner)).toBe("Polyglot");
        // D-36: the P-bubble mark, not the mascot, is the header logo.
        const mark = inner.match(/<svg\b[^>]*>/)?.[0] ?? "";
        expect(mark).toContain("data-logo-mark");
        expect(mark).toContain('width="28"');
        expect(mark).not.toContain("data-mascot-mood");
        // The 320px row stays one line: tight button padding below sm.
        expect(html).toContain("px-2 sm:px-4");
      });
    }
  });
});
