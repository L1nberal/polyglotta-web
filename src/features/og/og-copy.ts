import { routing, type Locale } from "@/i18n/routing";
import en from "../../../messages/en.json";
import vi from "../../../messages/vi.json";
import zh from "../../../messages/zh.json";

/**
 * Strings drawn into the social share image (D-14), read straight from the
 * catalogs so the image is always in the page's locale. Pure and server-side
 * only: the glyph-coverage test (tests/og-image.test.tsx) walks every string
 * returned by `allOgStrings()` against the subset fonts' glyph list.
 */

type Catalog = typeof en;

const CATALOGS: Record<Locale, Catalog> = { en, vi, zh } as Record<Locale, Catalog>;

/**
 * The catalog keys the image draws. One list: `ogCopy` reads each key through
 * it and `allOgStrings` (walked by the glyph-coverage test) maps over it, so a
 * key cannot be drawn without being covered by the subset fonts.
 */
export const OG_TEXT_KEYS = [
  "landing.title",
  "landing.hero.title",
  "landing.tagline",
  "meta.og.alt",
  "onboarding.languages.vi",
  "onboarding.languages.en",
  "onboarding.languages.zh",
] as const;

export type OgTextKey = (typeof OG_TEXT_KEYS)[number];

export type OgCopy = {
  brand: string;
  headline: string;
  tagline: string;
  alt: string;
  languages: [string, string, string];
};

function read(locale: Locale, key: OgTextKey): string {
  let node: unknown = CATALOGS[locale];
  for (const part of key.split(".")) {
    node = (node as Record<string, unknown>)[part];
  }
  if (typeof node !== "string") {
    throw new Error(`[og] catalog key ${key} is not a string in ${locale}`);
  }
  return node;
}

/**
 * Text up to and including the first sentence end: ". " (Latin) or "。"
 * (Chinese). The whole text when there is no boundary.
 */
export function firstSentence(text: string): string {
  const cjk = text.indexOf("。");
  const latin = text.indexOf(". ");
  const end = Math.min(
    cjk === -1 ? Infinity : cjk + 1,
    latin === -1 ? Infinity : latin + 1,
  );
  return end === Infinity ? text : text.slice(0, end);
}

/** The text of one key as the image draws it (the tagline is cut to one sentence). */
function drawn(locale: Locale, key: OgTextKey): string {
  const text = read(locale, key);
  return key === "landing.tagline" ? firstSentence(text) : text;
}

export function ogCopy(locale: Locale): OgCopy {
  const text = (key: OgTextKey) => drawn(locale, key);
  return {
    brand: text("landing.title"),
    headline: text("landing.hero.title"),
    tagline: text("landing.tagline"),
    alt: text("meta.og.alt"),
    languages: [
      text("onboarding.languages.vi"),
      text("onboarding.languages.en"),
      text("onboarding.languages.zh"),
    ],
  };
}

/** Every string the image uses, for vi, en and zh, from the one key list. */
export function allOgStrings(): string[] {
  return routing.locales.flatMap((locale) =>
    OG_TEXT_KEYS.map((key) => drawn(locale, key)),
  );
}
