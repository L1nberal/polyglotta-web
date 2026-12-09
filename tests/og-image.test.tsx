// @vitest-environment node
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as ogRoute from "@/app/[locale]/opengraph-image";
import { OG_FONT_FILES } from "@/features/og/load-fonts";
import { allOgStrings, firstSentence, ogCopy } from "@/features/og/og-copy";
import { renderOgImage } from "@/features/og/render-og";
import { routing } from "@/i18n/routing";
import en from "../messages/en.json";
import viCatalog from "../messages/vi.json";
import zh from "../messages/zh.json";

describe("OG image copy", () => {
  it("reads the headline from the catalog of the locale", () => {
    expect(ogCopy("vi").headline).toBe(viCatalog.landing.hero.title);
    expect(ogCopy("en").headline).toBe(en.landing.hero.title);
    expect(ogCopy("zh").headline).toBe(zh.landing.hero.title);
  });

  it("cuts the tagline at the first sentence", () => {
    expect(firstSentence(en.landing.tagline).endsWith("link.")).toBe(true);
    expect(firstSentence(zh.landing.tagline).endsWith("。")).toBe(true);
    expect(firstSentence("No boundary here")).toBe("No boundary here");
  });

  it("shows the three language pills in every locale", () => {
    for (const locale of routing.locales) {
      expect(ogCopy(locale).languages).toEqual(["Tiếng Việt", "English", "中文"]);
    }
  });
});

describe("OG image route module", () => {
  it("is 1200x630 PNG and static for the three locales", () => {
    expect(ogRoute.size).toEqual({ width: 1200, height: 630 });
    expect(ogRoute.contentType).toBe("image/png");
    expect(ogRoute.generateStaticParams()).toEqual([
      { locale: "vi" },
      { locale: "en" },
      { locale: "zh" },
    ]);
  });
});

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

describe("OG image render", () => {
  for (const locale of routing.locales) {
    it(`renders a PNG for ${locale}`, async () => {
      const response = await renderOgImage(locale);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/png");
      const bytes = new Uint8Array(await response.arrayBuffer());
      expect(Array.from(bytes.slice(0, 4))).toEqual(PNG_SIGNATURE);
      expect(bytes.length).toBeGreaterThan(10_000);

      // Optional visual check: OG_PREVIEW_DIR=/some/dir writes the PNGs.
      const dir = process.env.OG_PREVIEW_DIR;
      if (dir) {
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, `og-${locale}.png`), bytes);
      }
    });
  }
});

const FONT_DIR = join(process.cwd(), "src/assets/fonts");
const GLYPHS = readFileSync(join(FONT_DIR, "og-glyphs.txt"), "utf8");

/** Non-whitespace characters of `text` that the subset fonts were not built from. */
function missingGlyphs(text: string, glyphs: string): string[] {
  const covered = new Set(glyphs);
  const missing = new Set<string>();
  for (const ch of text) {
    if (/\s/u.test(ch)) continue;
    if (!covered.has(ch)) missing.add(ch);
  }
  return [...missing];
}

describe("OG image guards", () => {
  it("every OG character occurs in og-glyphs.txt (the subset fonts' source text)", () => {
    const missing = missingGlyphs(allOgStrings().join(""), GLYPHS);
    expect(
      missing,
      `OG text uses characters missing from og-glyphs.txt: ${missing.join(" ")}. ` +
        "Regenerate og-glyphs.txt and the four fonts, see src/assets/fonts/SUBSETTING.md",
    ).toEqual([]);
  });

  it("the coverage helper reports a character that is not in the glyph list", () => {
    expect(missingGlyphs("Polyglot\u0100", GLYPHS)).toEqual(["\u0100"]);
    expect(missingGlyphs("Polyglot tiếng 中文", GLYPHS)).toEqual([]);
  });

  it("every OG string is NFC so Vietnamese marks position correctly", () => {
    for (const s of allOgStrings()) {
      expect(s, `not NFC: ${s}`).toBe(s.normalize("NFC"));
    }
  });

  it("keeps the four fonts under 400,000 bytes (500 KB ImageResponse cap)", () => {
    expect(OG_FONT_FILES).toHaveLength(4);
    const total = OG_FONT_FILES.reduce(
      (sum, { file }) => sum + statSync(join(FONT_DIR, file)).size,
      0,
    );
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThan(400_000);
  });

  it("ships both SIL OFL licence texts beside the fonts", () => {
    for (const name of ["OFL-NotoSans.txt", "OFL-NotoSansSC.txt"]) {
      const text = readFileSync(join(FONT_DIR, name), "utf8");
      expect(text.toUpperCase()).toContain("SIL OPEN FONT LICENSE");
    }
  });
});
