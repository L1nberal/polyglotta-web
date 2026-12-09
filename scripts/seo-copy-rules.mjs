#!/usr/bin/env node
// SEO copy contract of the landing page (plan 06-49, gap G-06-4, PUB-02): the rules every
// keyword-targeted title, description, heading, tagline and share-image string must keep, as code.
// Node built-ins only; nothing is installed. The same module checks the proposed block, the approved
// block, the catalogs once the approval is applied and the built pages (CLI modes below).
//
//   node scripts/seo-copy-rules.mjs --doc <06-SEO-COPY.md> --block proposed|approved [--locale vi|en|zh]
//
// Prints "SEO-COPY <locale> PASS" or "SEO-COPY <locale> FAIL <key> <rule>: <detail>" lines and exits 1
// on any failure.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const LOCALES = ["vi", "en", "zh"];
export const BRAND = "Polyglot";

/**
 * The catalog keys the contract may change (values only; the key structure of the catalogs stays
 * stable). Anything else in a block is a failure.
 */
export const CONTRACT_KEYS = [
  "meta.landing.title",
  "meta.landing.description",
  "meta.og.alt",
  "landing.hero.title",
  "landing.tagline",
  "landing.how.title",
  "landing.features.title",
  ...["step1", "step2", "step3"].flatMap((step) => [
    `landing.how.${step}.title`,
    `landing.how.${step}.body`,
  ]),
  ...["meanings", "youtube", "collections", "srs", "languages"].flatMap((feature) => [
    `landing.features.${feature}.title`,
    `landing.features.${feature}.body`,
  ]),
];

/** A block that lacks one of these fails; every other contract key is optional and skipped. */
const REQUIRED_KEYS = ["meta.landing.title", "meta.landing.description", "meta.og.alt"];

const H2_KEYS = ["landing.how.title", "landing.features.title"];
const ITEM_TITLE_KEYS = CONTRACT_KEYS.filter((key) => /\.(step\d|meanings|youtube|collections|srs|languages)\.title$/.test(key));
const ITEM_BODY_KEYS = CONTRACT_KEYS.filter((key) => /\.(step\d|meanings|youtube|collections|srs|languages)\.body$/.test(key));

/**
 * Claims Polyglot cannot back, per category and language (PUB-02 prohibition). Latin terms match whole
 * words only ("freely" and "đánh giá" never match by accident). Chinese has no word boundaries, so its
 * terms are whole phrases ("第一步" and "最好先" never match). Every language's list is applied to every
 * string, whatever the page language.
 */
export const BANNED_TERMS = {
  pricing: {
    en: ["free", "price", "prices", "pricing", "cheap", "premium", "subscription", "discount"],
    vi: ["miễn phí", "giá rẻ", "bảng giá", "khuyến mãi", "gói cao cấp"],
    zh: ["免费", "价格", "便宜", "付费", "折扣", "订阅"],
  },
  superlatives: {
    en: [
      "best", "number one", "#1", "no. 1", "top-rated", "top rated", "rating", "ratings", "ranked",
      "ranking", "most popular", "fastest", "ultimate", "world-class", "leading",
    ],
    vi: ["tốt nhất", "số 1", "số một", "hàng đầu", "xếp hạng", "phổ biến nhất", "nhanh nhất", "hiệu quả nhất"],
    zh: ["最好的", "最佳", "排名第一", "第一名", "榜首", "顶级", "最受欢迎", "最快", "最有效"],
  },
  examPrep: {
    en: ["exam prep", "exam preparation", "test prep", "test preparation", "IELTS", "TOEIC", "TOEFL", "JLPT", "TOPIK"],
    vi: ["luyện thi", "ôn thi", "IELTS", "TOEIC", "TOEFL", "JLPT", "TOPIK"],
    zh: ["备考", "雅思", "托福", "托业", "应试", "考试准备"],
  },
  otherLanguages: {
    en: [
      "Korean", "Japanese", "Spanish", "French", "German", "Russian", "Thai", "Arabic", "Italian",
      "Portuguese", "Hindi", "Indonesian", "Cantonese",
    ],
    vi: [
      "tiếng Hàn", "tiếng Nhật", "tiếng Tây Ban Nha", "tiếng Pháp", "tiếng Đức", "tiếng Nga",
      "tiếng Thái", "tiếng Ả Rập", "tiếng Ý", "tiếng Bồ Đào Nha", "tiếng Hindi", "tiếng Indonesia",
      "tiếng Quảng Đông",
    ],
    zh: [
      "韩语", "日语", "西班牙语", "法语", "德语", "俄语", "泰语", "阿拉伯语", "意大利语", "葡萄牙语",
      "印地语", "印尼语", "粤语", "韩文", "日文", "法文", "德文",
    ],
  },
};

/** Length bounds are code points (Array.from), not UTF-16 units. h1 units are letter-bounce units. */
export const COPY_RULES = {
  en: {
    title: { min: 30, max: 60 },
    description: { min: 110, max: 160 },
    ogAltMax: 125,
    h1: { maxUnits: 48, maxCodePoints: 51, stop: "." },
    taglineFirstMax: 70,
    taglineMax: 150,
    h2Max: 40,
    itemTitleMax: 40,
    itemBodyMax: 160,
  },
  vi: {
    title: { min: 30, max: 60 },
    description: { min: 110, max: 160 },
    ogAltMax: 125,
    h1: { maxUnits: null, maxCodePoints: 56, stop: "." },
    taglineFirstMax: 70,
    taglineMax: 150,
    h2Max: 40,
    itemTitleMax: 40,
    itemBodyMax: 160,
  },
  zh: {
    title: { min: 12, max: 30 },
    description: { min: 40, max: 80 },
    ogAltMax: 125,
    h1: { maxUnits: 48, maxCodePoints: null, stop: "。" },
    taglineFirstMax: 35,
    taglineMax: 60,
    h2Max: 16,
    itemTitleMax: 16,
    itemBodyMax: 80,
  },
};

/** The primary may appear at most once in the title and twice in the description. */
export const PRIMARY_MAX = { title: 1, description: 2 };

/* ---------------------------------------------------------------- text helpers */

const cp = (text) => Array.from(text).length;

/** Text up to and including the first sentence end (". " or "。"), as features/og/og-copy.ts cuts it. */
export function firstSentence(text) {
  const cjk = text.indexOf("。");
  const latin = text.indexOf(". ");
  const end = Math.min(cjk === -1 ? Infinity : cjk + 1, latin === -1 ? Infinity : latin + 1);
  return end === Infinity ? text : text.slice(0, end);
}

// heroUnits mirrors features/landing/hero-words.ts (splitHeroTitle and splitHeroUnits), which is
// TypeScript and cannot be imported here. Keep the two in step.
const WHITESPACE_RUN = /(\s+)/;

function splitOnWhitespace(title) {
  return title
    .split(WHITESPACE_RUN)
    .filter((part) => part.length > 0)
    .map((part) => ({ text: part, word: !/^\s+$/.test(part) }));
}

function splitChinese(title) {
  const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
  const segments = [];
  for (const part of segmenter.segment(title)) {
    if (/^\s+$/.test(part.segment)) {
      segments.push({ text: part.segment, word: false });
      continue;
    }
    const previous = segments[segments.length - 1];
    if (!part.isWordLike && previous?.word) previous.text += part.segment;
    else segments.push({ text: part.segment, word: true });
  }
  return segments;
}

function splitHeroUnits(word, locale) {
  if (locale === "vi") return [word];
  const graphemes = new Intl.Segmenter("und", { granularity: "grapheme" });
  for (const part of graphemes.segment(word)) {
    if (Array.from(part.segment).length > 1) return [word];
  }
  return Array.from(word);
}

/**
 * Number of motion units the hero headline has: one per code point in en and zh, one per word in vi
 * (a word whose grapheme spans several code points stays whole).
 * @param {string} text
 * @param {string} locale
 * @returns {number}
 */
export function heroUnits(text, locale) {
  const segments = locale === "zh" ? splitChinese(text) : splitOnWhitespace(text);
  return segments
    .filter((segment) => segment.word)
    .reduce((sum, segment) => sum + splitHeroUnits(segment.text, locale).length, 0);
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const HAN = /\p{Script=Han}/u;

/** True when the text contains the banned term (whole word for Latin and Vietnamese, phrase for Chinese). */
function containsTerm(text, term) {
  const haystack = text.normalize("NFC");
  const needle = term.normalize("NFC");
  if (HAN.test(needle)) return haystack.toLowerCase().includes(needle.toLowerCase());
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needle)}(?![\\p{L}\\p{N}])`, "iu");
  return pattern.test(haystack);
}

function bannedHits(text) {
  const hits = [];
  for (const [category, byLocale] of Object.entries(BANNED_TERMS)) {
    for (const terms of Object.values(byLocale)) {
      for (const term of terms) {
        if (containsTerm(text, term)) hits.push(`${category}: "${term}"`);
      }
    }
  }
  return hits;
}

function countOccurrences(text, phrase) {
  const haystack = text.normalize("NFC").toLowerCase();
  const needle = phrase.normalize("NFC").toLowerCase();
  if (needle === "") return 0;
  let count = 0;
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) count += 1;
  return count;
}

/* ---------------------------------------------------------------- checkCopy */

/**
 * @typedef {{ key: string, rule: string, detail: string }} Failure
 * @typedef {{ primary: string, secondary: readonly string[] }} Targets
 */

/**
 * Checks one locale's strings (flat catalog keys) against COPY_RULES and BANNED_TERMS. The target
 * rules run only when `targets` is given.
 * @param {string} locale
 * @param {Record<string, string>} strings
 * @param {Targets | null} [targets]
 * @returns {Failure[]}
 */
export function checkCopy(locale, strings, targets) {
  const rules = COPY_RULES[locale];
  if (!rules) throw new Error(`[seo-copy] unknown locale ${locale}`);
  /** @type {Failure[]} */
  const failures = [];
  const fail = (key, rule, detail) => failures.push({ key, rule, detail });

  if (targets) {
    const secondary = Array.isArray(targets.secondary) ? targets.secondary : [];
    const valid =
      typeof targets.primary === "string" &&
      targets.primary.trim() !== "" &&
      secondary.length >= 2 &&
      secondary.length <= 4 &&
      secondary.every((phrase) => typeof phrase === "string" && phrase.trim() !== "");
    if (!valid) fail("targets", "targets", "needs one primary and two to four secondary phrases");
  }

  for (const key of REQUIRED_KEYS) {
    if (!(key in strings)) fail(key, "missing-key", "required key is absent");
  }

  for (const [key, value] of Object.entries(strings)) {
    if (!CONTRACT_KEYS.includes(key)) {
      fail(key, "contract-key", "key is outside CONTRACT_KEYS");
      continue;
    }
    if (typeof value !== "string" || value.trim() === "") {
      fail(key, "not-string", "value must be a non-empty string");
      continue;
    }

    const length = cp(value);
    if (value !== value.normalize("NFC")) fail(key, "nfc", "string is not NFC-normalized");
    if (/[!！]/.test(value)) fail(key, "exclamation", "no exclamation marks (D-04 tone)");
    for (const hit of bannedHits(value)) fail(key, "banned-term", hit);

    if (key === "meta.landing.title") {
      if (!value.includes(BRAND)) fail(key, "title-brand", `title must contain "${BRAND}"`);
      if (length < rules.title.min || length > rules.title.max) {
        fail(key, "title-length", `${length} code points, allowed ${rules.title.min}-${rules.title.max}`);
      }
      if (targets && typeof targets.primary === "string" && targets.primary !== "") {
        const n = countOccurrences(value, targets.primary);
        if (n === 0) fail(key, "title-primary", `title must contain the primary "${targets.primary}"`);
        if (n > PRIMARY_MAX.title) fail(key, "title-primary-repeat", `primary appears ${n} times, at most ${PRIMARY_MAX.title}`);
      }
    } else if (key === "meta.landing.description") {
      if (length < rules.description.min || length > rules.description.max) {
        fail(key, "description-length", `${length} code points, allowed ${rules.description.min}-${rules.description.max}`);
      }
      if (targets && typeof targets.primary === "string" && targets.primary !== "") {
        const n = countOccurrences(value, targets.primary);
        if (n === 0) fail(key, "description-primary", `description must contain the primary "${targets.primary}"`);
        if (n > PRIMARY_MAX.description) {
          fail(key, "description-primary-repeat", `primary appears ${n} times, at most ${PRIMARY_MAX.description}`);
        }
        const secondary = Array.isArray(targets.secondary) ? targets.secondary : [];
        if (!secondary.some((phrase) => countOccurrences(value, phrase) > 0)) {
          fail(key, "description-secondary", "description must contain at least one secondary phrase");
        }
      }
    } else if (key === "meta.og.alt") {
      if (length > rules.ogAltMax) fail(key, "alt-length", `${length} code points, at most ${rules.ogAltMax}`);
      if (!value.startsWith(BRAND)) fail(key, "alt-brand", `alt text must start with "${BRAND}"`);
    } else if (key === "landing.hero.title") {
      const units = heroUnits(value, locale);
      if (rules.h1.maxUnits !== null && units > rules.h1.maxUnits) {
        fail(key, "h1-units", `${units} motion units, at most ${rules.h1.maxUnits}`);
      }
      if (rules.h1.maxCodePoints !== null && length > rules.h1.maxCodePoints) {
        fail(key, "h1-length", `${length} code points, at most ${rules.h1.maxCodePoints} (two lines at 1280 px)`);
      }
      if (!value.endsWith(rules.h1.stop)) fail(key, "h1-final-stop", `h1 must end with "${rules.h1.stop}"`);
    } else if (key === "landing.tagline") {
      const first = cp(firstSentence(value));
      if (first > rules.taglineFirstMax) {
        fail(key, "tagline-first-sentence", `${first} code points, at most ${rules.taglineFirstMax} (share image line)`);
      }
      if (length > rules.taglineMax) fail(key, "tagline-length", `${length} code points, at most ${rules.taglineMax}`);
    } else if (H2_KEYS.includes(key)) {
      if (length > rules.h2Max) fail(key, "h2-length", `${length} code points, at most ${rules.h2Max}`);
    } else if (ITEM_TITLE_KEYS.includes(key)) {
      if (length > rules.itemTitleMax) fail(key, "item-title-length", `${length} code points, at most ${rules.itemTitleMax}`);
    } else if (ITEM_BODY_KEYS.includes(key)) {
      if (length > rules.itemBodyMax) fail(key, "item-body-length", `${length} code points, at most ${rules.itemBodyMax}`);
    }
  }
  return failures;
}

/* ---------------------------------------------------------------- doc blocks */

/**
 * Returns the parsed json fence that follows the line `<!-- seo-copy:<kind> -->` in the document.
 * @param {string} docText
 * @param {"proposed" | "approved"} kind
 * @returns {any}
 */
export function extractBlock(docText, kind) {
  const marker = `<!-- seo-copy:${kind} -->`;
  const lines = docText.split("\n");
  const at = lines.map((line, i) => (line.trim() === marker ? i : -1)).filter((i) => i !== -1);
  if (at.length !== 1) {
    throw new Error(`marker ${marker} must appear exactly once on its own line, found ${at.length}`);
  }
  const open = lines.findIndex((line, i) => i > at[0] && /^```json\s*$/.test(line));
  if (open === -1) throw new Error(`no json fence after ${marker}`);
  const close = lines.findIndex((line, i) => i > open && /^```\s*$/.test(line));
  if (close === -1) throw new Error(`json fence after ${marker} is not closed`);
  try {
    return JSON.parse(lines.slice(open + 1, close).join("\n"));
  } catch (error) {
    throw new Error(`json after ${marker} does not parse: ${error.message}`);
  }
}

/* ---------------------------------------------------------------- applied catalogs */

/**
 * @typedef {{ locale: string, key: string, rule: string, detail: string }} CatalogFailure
 */

/**
 * Proves an applied catalog matches the approval: every approved key equals the catalog value and, when
 * a baseline is given, every other key equals the baseline (so only the approved scope moved) and no key
 * was added or removed. Catalogs are flat maps (dotted keys) per locale.
 * @param {{ approved: { strings?: Record<string, Record<string, string>> }, catalogs: Record<string, Record<string, string>>, baseline?: Record<string, Record<string, string>> }} input
 * @returns {CatalogFailure[]}
 */
export function compareCatalogs({ approved, catalogs, baseline }) {
  /** @type {CatalogFailure[]} */
  const failures = [];
  for (const [locale, catalog] of Object.entries(catalogs)) {
    const want = approved.strings?.[locale] ?? {};
    for (const [key, value] of Object.entries(want)) {
      if (catalog[key] !== value) {
        failures.push({
          locale,
          key,
          rule: "differs-from-approved",
          detail: `catalog has ${JSON.stringify(catalog[key] ?? null)}, approved ${JSON.stringify(value)}`,
        });
      }
    }
    const before = baseline?.[locale];
    if (!before) continue;
    for (const key of new Set([...Object.keys(before), ...Object.keys(catalog)])) {
      if (key in want) continue;
      if (!(key in before)) failures.push({ locale, key, rule: "key-added", detail: "key is not in the baseline" });
      else if (!(key in catalog)) failures.push({ locale, key, rule: "key-removed", detail: "key is missing from the catalog" });
      else if (before[key] !== catalog[key]) {
        failures.push({ locale, key, rule: "differs-from-baseline", detail: "key is outside the approved scope but changed" });
      }
    }
  }
  return failures;
}

/* ---------------------------------------------------------------- built pages */

function decodeEntities(text) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/** Attributes of one tag, in any order, quoted or bare (same reading as scripts/check-fonts.mjs). */
function attributes(tag) {
  const attrs = {};
  for (const match of tag.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return attrs;
}

function metaValues(html, attribute, name) {
  const values = [];
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(tag);
    if (attrs[attribute]?.toLowerCase() === name && attrs.content !== undefined) values.push(decodeEntities(attrs.content));
  }
  return values;
}

function jsonLdDescriptions(html) {
  const found = [];
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try {
      data = JSON.parse(match[1]);
    } catch {
      continue;
    }
    const nodes = Array.isArray(data) ? data : [data];
    for (const node of nodes.flatMap((n) => (Array.isArray(n?.["@graph"]) ? n["@graph"] : [n]))) {
      if (typeof node?.description === "string") found.push(node.description);
    }
  }
  return found;
}

function visibleText(html) {
  return decodeEntities(
    html
      .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ");
}

/**
 * Proves a built page carries the approved strings: title, meta description, og and twitter text, every
 * JSON-LD description, the og:image alt and the h1 aria-label, for the keys the approval covers, plus
 * the visible text of the tagline and the two h2 headings. Entities are decoded before comparing.
 * @param {string} html
 * @param {string} locale
 * @param {{ strings?: Record<string, Record<string, string>> }} approved
 * @returns {{ key: string, place: string, detail: string }[]}
 */
export function htmlReport(html, locale, approved) {
  const want = approved.strings?.[locale] ?? {};
  const failures = [];
  const expectAll = (key, place, actual) => {
    if (actual.length === 0) failures.push({ key, place, detail: "not found in the page" });
    for (const value of actual) {
      if (value !== want[key]) failures.push({ key, place, detail: `page has ${JSON.stringify(value)}, approved ${JSON.stringify(want[key])}` });
    }
  };

  if ("meta.landing.title" in want) {
    const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    expectAll("meta.landing.title", "title", title ? [decodeEntities(title[1])] : []);
    expectAll("meta.landing.title", "og:title", metaValues(html, "property", "og:title"));
    expectAll("meta.landing.title", "twitter:title", metaValues(html, "name", "twitter:title"));
  }
  if ("meta.landing.description" in want) {
    expectAll("meta.landing.description", "meta description", metaValues(html, "name", "description"));
    expectAll("meta.landing.description", "og:description", metaValues(html, "property", "og:description"));
    expectAll("meta.landing.description", "twitter:description", metaValues(html, "name", "twitter:description"));
    expectAll("meta.landing.description", "ld+json description", jsonLdDescriptions(html));
  }
  if ("meta.og.alt" in want) {
    expectAll("meta.og.alt", "og:image:alt", metaValues(html, "property", "og:image:alt"));
  }
  if ("landing.hero.title" in want) {
    const labels = [];
    for (const [tag] of html.matchAll(/<h1\b[^>]*>/gi)) {
      const label = attributes(tag)["aria-label"];
      if (label !== undefined) labels.push(decodeEntities(label));
    }
    expectAll("landing.hero.title", "h1 aria-label", labels);
  }
  const text = visibleText(html);
  for (const key of ["landing.tagline", ...H2_KEYS]) {
    if (key in want && !text.includes(want[key].replace(/\s+/g, " "))) {
      failures.push({ key, place: "visible text", detail: "approved text is not in the page" });
    }
  }
  return failures;
}

/* ---------------------------------------------------------------- CLI */

function option(argv, name) {
  const at = argv.indexOf(name);
  return at === -1 ? undefined : argv[at + 1];
}

function selectLocales(argv) {
  const only = option(argv, "--locale");
  if (only === undefined) return LOCALES;
  if (!LOCALES.includes(only)) throw new Error(`--locale must be one of ${LOCALES.join(", ")}`);
  return [only];
}

function reportFailures(label, locale, failures) {
  for (const f of failures) {
    const where = f.key ? ` ${f.key}` : "";
    const rule = f.rule ? ` ${f.rule}` : "";
    console.log(`${label} ${locale} FAIL${where}${rule}: ${f.detail}`);
  }
}

function runDocMode(argv) {
  const docPath = option(argv, "--doc");
  const kind = option(argv, "--block");
  if (!docPath || (kind !== "proposed" && kind !== "approved")) {
    throw new Error("usage: --doc <path> --block proposed|approved [--locale vi|en|zh]");
  }
  const block = extractBlock(readFileSync(resolve(docPath), "utf8"), kind);
  let failed = false;
  for (const locale of selectLocales(argv)) {
    const strings = block.strings?.[locale];
    if (!strings) {
      console.log(`SEO-COPY ${locale} FAIL block: no strings for this locale in the ${kind} block`);
      failed = true;
      continue;
    }
    const failures = checkCopy(locale, strings, block.targets?.[locale] ?? null);
    if (block.targets?.[locale] === undefined) {
      failures.push({ key: "targets", rule: "targets", detail: "the block has no targets for this locale" });
    }
    if (failures.length === 0) console.log(`SEO-COPY ${locale} PASS`);
    else {
      reportFailures("SEO-COPY", locale, failures);
      failed = true;
    }
  }
  return failed ? 1 : 0;
}

/** The approved block is read from --doc, by default the phase's 06-SEO-COPY.md (found from this script's location). */
const DEFAULT_DOC = new URL(
  "../docs/06-SEO-COPY.md",
  import.meta.url,
);

function approvedBlock(argv) {
  const docPath = option(argv, "--doc");
  const text = readFileSync(docPath ? resolve(docPath) : DEFAULT_DOC, "utf8");
  return extractBlock(text, "approved");
}

function flatten(node, prefix = "") {
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === "string") out[prefix + key] = value;
    else if (value && typeof value === "object") Object.assign(out, flatten(value, `${prefix}${key}.`));
  }
  return out;
}

function readCatalogs(dir, locales) {
  const catalogs = {};
  for (const locale of locales) {
    catalogs[locale] = flatten(JSON.parse(readFileSync(resolve(dir, `${locale}.json`), "utf8")));
  }
  return catalogs;
}

function runCatalogsMode(argv) {
  const approved = approvedBlock(argv);
  const locales = selectLocales(argv);
  const catalogs = readCatalogs(option(argv, "--catalogs"), locales);
  const baselineDir = option(argv, "--baseline");
  const baseline = baselineDir ? readCatalogs(baselineDir, locales) : undefined;
  let failed = false;
  for (const locale of locales) {
    const failures = [];
    if (!approved.strings?.[locale]) failures.push({ key: "", rule: "", detail: "the approved block has no strings for this locale" });
    const contract = Object.fromEntries(Object.entries(catalogs[locale]).filter(([key]) => CONTRACT_KEYS.includes(key)));
    failures.push(...checkCopy(locale, contract, approved.targets?.[locale] ?? null));
    failures.push(
      ...compareCatalogs({
        approved,
        catalogs: { [locale]: catalogs[locale] },
        baseline: baseline ? { [locale]: baseline[locale] } : undefined,
      }),
    );
    if (failures.length === 0) console.log(`SEO-APPLIED ${locale} PASS`);
    else {
      reportFailures("SEO-APPLIED", locale, failures);
      failed = true;
    }
  }
  return failed ? 1 : 0;
}

function runHtmlMode(argv) {
  const locale = option(argv, "--locale");
  if (!LOCALES.includes(locale)) throw new Error("--html needs --locale vi|en|zh");
  const approved = approvedBlock(argv);
  const html = readFileSync(resolve(option(argv, "--html")), "utf8");
  const failures = htmlReport(html, locale, approved).map((f) => ({ key: f.key, rule: f.place, detail: f.detail }));
  if (!approved.strings?.[locale]) failures.push({ key: "", rule: "", detail: "the approved block has no strings for this locale" });
  if (failures.length === 0) {
    console.log(`SEO-HTML ${locale} PASS`);
    return 0;
  }
  reportFailures("SEO-HTML", locale, failures);
  return 1;
}

const USAGE =
  "usage: --doc <path> --block proposed|approved [--locale l] | --catalogs <dir> [--baseline <dir>] [--doc <path>] [--locale l] | --html <file> --locale l [--doc <path>]";

function main(argv) {
  try {
    if (argv.includes("--catalogs")) return runCatalogsMode(argv);
    if (argv.includes("--html")) return runHtmlMode(argv);
    if (argv.includes("--doc") && argv.includes("--block")) return runDocMode(argv);
    throw new Error(USAGE);
  } catch (error) {
    console.error(`SEO-COPY FAIL ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main(process.argv.slice(2)));
}
