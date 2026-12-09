// D-21, D-34 / UI-SPEC "G-06-3.1 Background and colour": WCAG contrast over the light palette declared in
// globals.css. Each :root token is written as an OKLCH value with its hex in a trailing comment;
// this test reads those hex comments, so it checks the declared palette. (A hex comment that
// disagrees with its OKLCH value is a review matter, not something this test can see.)
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

/** The text between `:root {` and its closing brace (the first top-level block after it). */
function rootBlock(source: string): string {
  const start = source.indexOf(":root {");
  if (start < 0) throw new Error("globals.css has no :root block");
  const end = source.indexOf("\n}", start);
  return source.slice(start, end);
}

type Token = { hex: string; hue: number };

function parseTokens(block: string): Map<string, Token> {
  const tokens = new Map<string, Token>();
  for (const line of block.split("\n")) {
    const match = line.match(
      /^\s*--([a-z0-9-]+):\s*oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)\s*;\s*\/\*\s*(#[0-9a-fA-F]{6})\s*\*\//,
    );
    if (match) {
      tokens.set(match[1], { hex: match[5].toUpperCase(), hue: Number(match[4]) });
    }
  }
  return tokens;
}

const tokens = parseTokens(rootBlock(css));

function token(name: string): Token {
  const found = tokens.get(name);
  if (!found) {
    throw new Error(`token --${name} has no OKLCH value with a hex comment in the :root block of globals.css`);
  }
  return found;
}

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Foreground at `alpha` composited over `background` (both opaque sRGB triples). */
function blend(foreground: Rgb, background: Rgb, alpha: number): Rgb {
  return foreground.map((channel, i) => channel * alpha + background[i] * (1 - alpha)) as Rgb;
}

const rgb = (name: string): Rgb => hexToRgb(token(name).hex);

const INK = "foreground";
const TINTS = ["coral-tint", "teal-tint", "sun-tint", "violet-tint"];
const BANDS = ["band-sky", "band-teal", "band-violet"];
const LIGHT_SURFACES = ["background", "card", "muted", "accent", ...TINTS, ...BANDS];

type Pair = { label: string; fg: Rgb; bg: Rgb; min: number };
const pairs: Pair[] = [];

function text(fgName: string, bgName: string, min = 4.5) {
  pairs.push({ label: `${fgName} on ${bgName}`, fg: rgb(fgName), bg: rgb(bgName), min });
}

// G-06-3.1 floors on the ice family (D-34): ink at least 12.41:1, --primary as text at least
// 7.35:1, --muted-foreground at least 5.30:1 and the 80% focus ring at least 4.94:1.
const INK_MIN = 12.41;
const PRIMARY_TEXT_MIN = 7.35;
const MUTED_TEXT_MIN = 5.3;
const RING_MIN = 4.94;

// Ink on the ice background, card, every tint, band and the accent.
for (const surface of LIGHT_SURFACES) text(INK, surface, INK_MIN);

// Button label colours.
text("primary-foreground", "primary");
text("primary-foreground", "primary-hover");

// --primary (indigo, D-26) as text is allowed on every light surface, tints, bands and the
// accent included; --primary-hover as hover text likewise (G-06-2).
for (const surface of LIGHT_SURFACES) text("primary", surface, PRIMARY_TEXT_MIN);
for (const surface of LIGHT_SURFACES) text("primary-hover", surface);

// coral-ink on every light surface, tints included.
for (const surface of LIGHT_SURFACES) text("coral-ink", surface);

// muted-foreground on the ice background, card, muted, the accent and the bands.
for (const surface of ["background", "card", "muted", "accent", ...BANDS]) {
  text("muted-foreground", surface, MUTED_TEXT_MIN);
}

// Each ink on its own tint, and the shadcn secondary pair.
for (const colour of ["coral", "teal", "sun", "violet"]) text(`${colour}-ink`, `${colour}-tint`);
text("secondary-foreground", "secondary");
text("violet-ink", "band-violet");

// Non-text (3:1): every decorative hue stays distinguishable from the indigo primary (D-26).
for (const colour of ["violet", "coral", "sun", "teal"]) text(colour, "primary", 3);

// Destructive text on the ice background and card; white label on the destructive fill.
text("destructive", "background");
text("destructive", "card");
pairs.push({ label: "white on destructive", fg: [255, 255, 255], bg: rgb("destructive"), min: 4.5 });

// Input edges are non-text UI: 3:1 on the two surfaces fields sit on.
text("input", "card", 3);
text("input", "background", 3);

// Focus ring at 80% (ring-ring/80) blended over every light surface (G-06-3.1 floor).
for (const surface of LIGHT_SURFACES) {
  const surfaceRgb = rgb(surface);
  pairs.push({
    label: `ring at 80% over ${surface}`,
    fg: blend(rgb("ring"), surfaceRgb, 0.8),
    bg: surfaceRgb,
    min: RING_MIN,
  });
}

describe("light palette contrast (D-21, D-34)", () => {
  it("asserts at least 60 pairs", () => {
    expect(pairs.length).toBeGreaterThanOrEqual(60);
  });

  it("declares a hex comment for every refreshed token it reads", () => {
    for (const name of [
      "background",
      "foreground",
      "card",
      "muted",
      "muted-foreground",
      "accent",
      "primary",
      "primary-foreground",
      "primary-hover",
      "secondary",
      "secondary-foreground",
      "destructive",
      "input",
      "ring",
      "coral-ink",
      "teal-ink",
      "sun-ink",
      "violet-ink",
      ...TINTS,
      ...BANDS,
    ]) {
      expect(() => token(name), name).not.toThrow();
    }
  });

  it.each(pairs.map((pair) => [pair.label, pair] as const))("%s", (_label, pair) => {
    const ratio = contrast(pair.fg, pair.bg);
    expect(
      ratio,
      `${pair.label} is ${ratio.toFixed(2)}:1, needs at least ${pair.min}:1`,
    ).toBeGreaterThanOrEqual(pair.min);
  });

  it("keeps destructive at least 20 degrees of OKLCH hue from primary", () => {
    const raw = Math.abs(token("primary").hue - token("destructive").hue);
    const difference = Math.min(raw, 360 - raw);
    expect(difference).toBeGreaterThanOrEqual(20);
  });
});
