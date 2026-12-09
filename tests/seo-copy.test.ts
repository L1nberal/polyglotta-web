import { describe, expect, it } from "vitest";
import { CONTRACT_KEYS, checkCopy } from "../scripts/seo-copy-rules.mjs";
import { flatten, loadCatalog } from "./helpers";

/**
 * The approved landing copy contract of gap G-06-4 (PUB-02), enforced in the normal web suite so a
 * later copy edit that drops a keyword target or breaks a copy rule fails here.
 *
 * SEO_TARGETS is copied from the approved block of
 * .planning/phases/06-landing-page-first-entry-experience/06-SEO-COPY.md (marker
 * `<!-- seo-copy:approved -->`). Tests must not read .planning files, so the constant lives here.
 * Change it only together with a new developer approval of the targets.
 */
export const SEO_TARGETS = {
  vi: {
    primary: "học từ vựng theo ngữ cảnh",
    secondary: [
      "học từ vựng tiếng Anh",
      "học từ vựng tiếng Trung",
      "học tiếng Anh qua YouTube",
      "lặp lại ngắt quãng",
    ],
  },
  en: {
    primary: "learn words in context",
    secondary: [
      "learn Chinese vocabulary",
      "learn Vietnamese vocabulary",
      "spaced repetition flashcards",
    ],
  },
  zh: {
    primary: "语境记单词",
    secondary: ["看视频学英语", "单词卡", "间隔重复", "越南语学习"],
  },
} as const;

type SeoLocale = keyof typeof SEO_TARGETS;

/** Every CONTRACT_KEYS value of one locale as the real catalog holds it. */
function contractValues(locale: SeoLocale): Record<string, string> {
  const all = flatten(loadCatalog(locale));
  const out: Record<string, string> = {};
  for (const key of CONTRACT_KEYS as string[]) {
    if (all[key] !== undefined) out[key] = all[key]!;
  }
  return out;
}

describe.each(["vi", "en", "zh"] as SeoLocale[])("landing copy contract (%s)", (locale) => {
  it("every contract key passes the copy rules with the approved targets", () => {
    const targets = SEO_TARGETS[locale];
    const failures = checkCopy(locale, contractValues(locale), {
      primary: targets.primary,
      secondary: [...targets.secondary],
    });
    expect(failures).toEqual([]);
  });
});
