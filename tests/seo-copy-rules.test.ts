import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import {
  BANNED_TERMS,
  CONTRACT_KEYS,
  checkCopy,
  compareCatalogs,
  extractBlock,
  heroUnits,
  htmlReport,
} from "../scripts/seo-copy-rules.mjs";
import { flatten, loadCatalog } from "./helpers";

/**
 * Copy rules of the landing SEO contract (06-49, G-06-4, PUB-02). The rules are code so that the
 * proposed copy, the approved copy, the applied catalogs (06-50) and the built pages are all
 * checked by one module: scripts/seo-copy-rules.mjs.
 */

const SCRIPT = fileURLToPath(new URL("../scripts/seo-copy-rules.mjs", import.meta.url));
const LOCALES = ["vi", "en", "zh"] as const;
type L = (typeof LOCALES)[number];

/** The contract keys of one locale as the catalog holds them today. */
function current(locale: L): Record<string, string> {
  const all = flatten(loadCatalog(locale));
  const out: Record<string, string> = {};
  for (const key of CONTRACT_KEYS as string[]) {
    if (all[key] !== undefined) out[key] = all[key]!;
  }
  return out;
}

/** Targets that are words the current catalog values really contain. */
const CURRENT_TARGETS = {
  en: { primary: "learn", secondary: ["spaced repetition", "flashcards"] },
  vi: { primary: "học", secondary: ["lặp lại ngắt quãng", "thẻ ghi nhớ"] },
  zh: { primary: "学", secondary: ["间隔重复", "闪卡"] },
} as const;

type Failure = { key: string; rule: string; detail: string };
function rulesOf(failures: Failure[], key: string): string[] {
  return failures.filter((f) => f.key === key).map((f) => f.rule);
}

describe("CONTRACT_KEYS and BANNED_TERMS", () => {
  it("lists only keys that exist in every catalog or are optional contract keys", () => {
    expect(CONTRACT_KEYS).toContain("meta.landing.title");
    expect(CONTRACT_KEYS).toContain("landing.hero.title");
    expect(CONTRACT_KEYS).toContain("landing.features.srs.body");
    expect(CONTRACT_KEYS).not.toContain("landing.cta");
    for (const locale of LOCALES) {
      const all = flatten(loadCatalog(locale));
      for (const key of CONTRACT_KEYS as string[]) {
        expect(all[key], `${locale} ${key}`).toBeTypeOf("string");
      }
    }
  });

  it("names the four ban categories in every language", () => {
    for (const category of ["pricing", "superlatives", "examPrep", "otherLanguages"]) {
      const group = (BANNED_TERMS as Record<string, Record<string, string[]>>)[category];
      expect(group, category).toBeDefined();
      for (const l of LOCALES) expect(group![l]!.length, `${category} ${l}`).toBeGreaterThan(0);
    }
  });
});

describe("heroUnits mirrors splitHeroUnits", () => {
  it("counts one unit per code point in en and zh and one per word in vi", () => {
    // 8 words: 4+4+3+4+4+5+3+5 letters, the last word carries the full stop
    expect(heroUnits("Turn what you read into words you keep.", "en")).toBe(32);
    expect(heroUnits("把你读到的内容变成记得住的词汇。", "zh")).toBe(16);
    expect(heroUnits("Biến những gì bạn đọc thành từ vựng bạn nhớ.", "vi")).toBe(10);
  });

  it("keeps a word whole when a grapheme spans several code points", () => {
    expect(heroUnits("e\u0301cole", "en")).toBe(1);
  });
});

describe("checkCopy on the current catalogs", () => {
  for (const locale of LOCALES) {
    it(`${locale}: every rule without a target passes`, () => {
      expect(checkCopy(locale, current(locale))).toEqual([]);
    });

    it(`${locale}: passes with targets the values contain`, () => {
      expect(checkCopy(locale, current(locale), CURRENT_TARGETS[locale])).toEqual([]);
    });
  }

  it("fails a key outside CONTRACT_KEYS", () => {
    const failures = checkCopy("en", { ...current("en"), "landing.cta": "Create account" });
    expect(rulesOf(failures, "landing.cta")).toEqual(["contract-key"]);
  });

  it("skips a missing optional key but fails a missing required key", () => {
    const strings = current("en");
    delete strings["landing.hero.title"];
    delete strings["landing.how.step1.body"];
    expect(checkCopy("en", strings)).toEqual([]);
    delete strings["meta.landing.title"];
    expect(rulesOf(checkCopy("en", strings), "meta.landing.title")).toEqual(["missing-key"]);
  });
});

describe("checkCopy names the key and the rule", () => {
  const en = () => current("en");
  const T = { primary: "learn vocabulary", secondary: ["spaced repetition", "flashcards"] };

  it("title: brand, length, primary and its repeat", () => {
    const noBrand = checkCopy("en", { ...en(), "meta.landing.title": "Learn vocabulary from what you read" }, T);
    expect(rulesOf(noBrand, "meta.landing.title")).toContain("title-brand");

    const tooLong = checkCopy("en", { ...en(), "meta.landing.title": `Polyglot: learn vocabulary ${"x".repeat(40)}` }, T);
    expect(rulesOf(tooLong, "meta.landing.title")).toContain("title-length");

    const noPrimary = checkCopy("en", { ...en(), "meta.landing.title": "Polyglot: words from what you read" }, T);
    expect(rulesOf(noPrimary, "meta.landing.title")).toContain("title-primary");

    const twice = checkCopy("en", { ...en(), "meta.landing.title": "Polyglot: learn vocabulary, learn vocabulary" }, T);
    expect(rulesOf(twice, "meta.landing.title")).toContain("title-primary-repeat");
  });

  it("zh title over 30 code points fails", () => {
    const zh = current("zh");
    const failures = checkCopy("zh", { ...zh, "meta.landing.title": `Polyglot：${"字".repeat(30)}` });
    expect(rulesOf(failures, "meta.landing.title")).toContain("title-length");
  });

  it("description: bounds, secondary, primary repeat", () => {
    const short = checkCopy("en", { ...en(), "meta.landing.description": "Learn vocabulary with spaced repetition." }, T);
    expect(rulesOf(short, "meta.landing.description")).toContain("description-length");

    const long = checkCopy("en", { ...en(), "meta.landing.description": `Learn vocabulary and spaced repetition. ${"word ".repeat(30)}` }, T);
    expect(rulesOf(long, "meta.landing.description")).toContain("description-length");

    const noSecondary = checkCopy(
      "en",
      { ...en(), "meta.landing.description": "Paste a passage or a YouTube link, then learn vocabulary from it in the sentences you actually found it in." },
      T,
    );
    expect(rulesOf(noSecondary, "meta.landing.description")).toContain("description-secondary");

    const thrice = checkCopy(
      "en",
      {
        ...en(),
        "meta.landing.description":
          "Learn vocabulary from a passage, learn vocabulary from a YouTube link, learn vocabulary with flashcards and spaced repetition.",
      },
      T,
    );
    expect(rulesOf(thrice, "meta.landing.description")).toContain("description-primary-repeat");
  });

  it("zh description over 80 code points fails", () => {
    const failures = checkCopy("zh", { ...current("zh"), "meta.landing.description": "字".repeat(81) });
    expect(rulesOf(failures, "meta.landing.description")).toContain("description-length");
  });

  it("og alt: length and brand", () => {
    const failures = checkCopy("en", { ...en(), "meta.og.alt": `Turn text into words ${"x".repeat(110)}` });
    expect(rulesOf(failures, "meta.og.alt")).toEqual(expect.arrayContaining(["alt-length", "alt-brand"]));
  });

  it("h1: motion units, line budget and the final stop", () => {
    const units = checkCopy("en", { ...en(), "landing.hero.title": `${"x".repeat(49)}.` });
    expect(rulesOf(units, "landing.hero.title")).toContain("h1-units");

    const lineBudget = checkCopy("en", { ...en(), "landing.hero.title": `${Array(14).fill("aaa").join(" ")}.` });
    expect(rulesOf(lineBudget, "landing.hero.title")).toContain("h1-length");
    expect(rulesOf(lineBudget, "landing.hero.title")).not.toContain("h1-units");

    const viLong = checkCopy("vi", { ...current("vi"), "landing.hero.title": `${Array(15).fill("abcd").join(" ")}.` });
    expect(rulesOf(viLong, "landing.hero.title")).toContain("h1-length");

    const noStopEn = checkCopy("en", { ...en(), "landing.hero.title": "Turn what you read into words you keep" });
    expect(rulesOf(noStopEn, "landing.hero.title")).toContain("h1-final-stop");

    const zhStop = checkCopy("zh", { ...current("zh"), "landing.hero.title": "把你读到的内容变成记得住的词汇." });
    expect(rulesOf(zhStop, "landing.hero.title")).toContain("h1-final-stop");

    const zhUnits = checkCopy("zh", { ...current("zh"), "landing.hero.title": `${"字".repeat(49)}。` });
    expect(rulesOf(zhUnits, "landing.hero.title")).toContain("h1-units");
  });

  it("tagline: first sentence and whole text", () => {
    const first = checkCopy("en", { ...en(), "landing.tagline": `${"Paste ".repeat(13)}it. Polyglot helps.` });
    expect(rulesOf(first, "landing.tagline")).toContain("tagline-first-sentence");

    const whole = checkCopy("en", { ...en(), "landing.tagline": `Paste a passage. ${"Polyglot helps you a lot. ".repeat(6)}` });
    expect(rulesOf(whole, "landing.tagline")).toContain("tagline-length");

    const zhFirst = checkCopy("zh", { ...current("zh"), "landing.tagline": `${"字".repeat(36)}。Polyglot 帮你。` });
    expect(rulesOf(zhFirst, "landing.tagline")).toContain("tagline-first-sentence");

    const zhWhole = checkCopy("zh", { ...current("zh"), "landing.tagline": `粘贴文字。${"字".repeat(60)}。` });
    expect(rulesOf(zhWhole, "landing.tagline")).toContain("tagline-length");
  });

  it("h2, step and feature text bounds", () => {
    const h2 = checkCopy("en", { ...en(), "landing.how.title": "x".repeat(41), "landing.features.title": "y".repeat(41) });
    expect(rulesOf(h2, "landing.how.title")).toContain("h2-length");
    expect(rulesOf(h2, "landing.features.title")).toContain("h2-length");

    const zhH2 = checkCopy("zh", { ...current("zh"), "landing.how.title": "字".repeat(17) });
    expect(rulesOf(zhH2, "landing.how.title")).toContain("h2-length");

    const item = checkCopy("en", {
      ...en(),
      "landing.how.step1.title": "x".repeat(41),
      "landing.features.srs.body": "y".repeat(161),
    });
    expect(rulesOf(item, "landing.how.step1.title")).toContain("item-title-length");
    expect(rulesOf(item, "landing.features.srs.body")).toContain("item-body-length");
  });

  it("NFC and exclamation marks", () => {
    const nfd = checkCopy("vi", { ...current("vi"), "landing.how.title": "Cách hoạt động".normalize("NFD") });
    expect(rulesOf(nfd, "landing.how.title")).toContain("nfc");

    const bang = checkCopy("en", { ...en(), "landing.how.title": "How it works!" });
    expect(rulesOf(bang, "landing.how.title")).toContain("exclamation");
    const fullWidth = checkCopy("zh", { ...current("zh"), "landing.how.title": "使用方法！" });
    expect(rulesOf(fullWidth, "landing.how.title")).toContain("exclamation");
  });

  it("targets: one primary and two to four secondary", () => {
    const bad = checkCopy("en", en(), { primary: "learn vocabulary", secondary: ["flashcards"] });
    expect(bad.some((f) => f.rule === "targets")).toBe(true);
    const tooMany = checkCopy("en", en(), { primary: "learn vocabulary", secondary: ["a", "b", "c", "d", "e"] });
    expect(tooMany.some((f) => f.rule === "targets")).toBe(true);
  });
});

describe("banned claim terms", () => {
  const banned: Record<L, string[]> = {
    en: ["Free vocabulary builder", "The best way to learn", "Number one for flashcards", "IELTS exam prep", "TOEIC words", "Learn Korean words", "Learn Japanese words", "Only $5 a month price"],
    vi: ["Học từ vựng miễn phí", "Cách học tốt nhất", "Ứng dụng số 1", "Luyện thi IELTS", "Học tiếng Hàn", "Học tiếng Nhật"],
    zh: ["免费学词汇", "最好的单词卡", "排名第一的应用", "备考雅思", "学习韩语", "学习日语"],
  };

  for (const locale of LOCALES) {
    for (const text of banned[locale]) {
      it(`${locale}: "${text}" is a banned claim`, () => {
        const failures = checkCopy(locale, { ...current(locale), "landing.how.title": text });
        expect(rulesOf(failures, "landing.how.title")).toContain("banned-term");
      });
    }
  }

  it("matches whole words only, so near-misses pass", () => {
    const ok = (locale: L, text: string) =>
      rulesOf(checkCopy(locale, { ...current(locale), "landing.how.title": text }), "landing.how.title");
    expect(ok("en", "Freely chosen words")).not.toContain("banned-term");
    expect(ok("en", "Bestow a meaning")).not.toContain("banned-term");
    expect(ok("vi", "Đánh giá từng từ")).not.toContain("banned-term");
    // Chinese has no word boundaries, so banned terms are whole phrases
    expect(ok("zh", "第一步：粘贴文字")).not.toContain("banned-term");
    expect(ok("zh", "最好先选词")).not.toContain("banned-term");
  });
});

describe("extractBlock", () => {
  const doc = [
    "# Doc",
    "<!-- seo-copy:proposed -->",
    "```json",
    '{ "targets": {}, "strings": { "en": { "meta.landing.title": "Polyglot: x" } } }',
    "```",
    "text",
    "<!-- seo-copy:approved -->",
    "```json",
    '{ "scope": "a" }',
    "```",
  ].join("\n");

  it("returns the json after the given marker", () => {
    expect(extractBlock(doc, "proposed")).toEqual({ targets: {}, strings: { en: { "meta.landing.title": "Polyglot: x" } } });
    expect(extractBlock(doc, "approved")).toEqual({ scope: "a" });
  });

  it("throws a clear error when the marker or the fence is missing", () => {
    expect(() => extractBlock("# nothing", "proposed")).toThrow(/seo-copy:proposed/);
    expect(() => extractBlock("<!-- seo-copy:proposed -->\nno fence", "proposed")).toThrow(/json fence/);
  });
});

describe("compareCatalogs", () => {
  const baseline = { en: current("en") };
  const approved = {
    scope: "a",
    strings: { en: { "meta.landing.title": "Polyglot: learn words in context" } },
  };
  const applied = { en: { ...current("en"), "meta.landing.title": "Polyglot: learn words in context" } };

  it("passes when approved keys equal the catalog and every other key equals the baseline", () => {
    expect(compareCatalogs({ approved, catalogs: applied, baseline })).toEqual([]);
  });

  it("names the locale and key of a value that differs from the approved string", () => {
    const stale = { en: { ...applied.en, "meta.landing.title": "Polyglot: something else" } };
    const failures = compareCatalogs({ approved, catalogs: stale, baseline });
    expect(failures).toEqual([expect.objectContaining({ locale: "en", key: "meta.landing.title", rule: "differs-from-approved" })]);
  });

  it("names a non-approved key that moved away from the baseline", () => {
    const drift = { en: { ...applied.en, "landing.tagline": "Changed without approval." } };
    const failures = compareCatalogs({ approved, catalogs: drift, baseline });
    expect(failures).toEqual([expect.objectContaining({ locale: "en", key: "landing.tagline", rule: "differs-from-baseline" })]);
  });

  it("names added and removed keys", () => {
    const added = { en: { ...applied.en, "landing.new": "x" } };
    expect(compareCatalogs({ approved, catalogs: added, baseline })).toEqual([
      expect.objectContaining({ locale: "en", key: "landing.new", rule: "key-added" }),
    ]);
    const removed = { en: { ...applied.en } };
    delete (removed.en as Record<string, string>)["landing.tagline"];
    expect(compareCatalogs({ approved, catalogs: removed, baseline })).toEqual([
      expect.objectContaining({ locale: "en", key: "landing.tagline", rule: "key-removed" }),
    ]);
  });

  it("without a baseline only the approved keys are compared", () => {
    expect(compareCatalogs({ approved, catalogs: applied })).toEqual([]);
    const stale = { en: { ...applied.en, "meta.landing.title": "x" } };
    expect(compareCatalogs({ approved, catalogs: stale }).length).toBe(1);
  });
});

describe("htmlReport", () => {
  const approved = {
    scope: "c",
    strings: {
      en: {
        "meta.landing.title": 'Polyglot: learn "words" in context & more',
        "meta.landing.description": "Paste a passage <b> or a link; it's simple.",
        "meta.og.alt": "Polyglot: words you keep",
        "landing.hero.title": "Learn words in context.",
        "landing.tagline": "Paste a passage. Polyglot helps.",
      },
    },
  };

  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

  function page(strings: Record<string, string>, overrides: Partial<Record<string, string>> = {}): string {
    const title = overrides.title ?? strings["meta.landing.title"]!;
    const desc = strings["meta.landing.description"]!;
    const ld = (data: object) =>
      `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
    return [
      "<!DOCTYPE html><html><head>",
      `<title>${esc(title)}</title>`,
      `<meta name="description" content="${esc(desc)}"/>`,
      `<meta property="og:title" content="${esc(strings["meta.landing.title"]!)}"/>`,
      `<meta property="og:description" content="${esc(desc)}"/>`,
      `<meta property="og:image:alt" content="${esc(strings["meta.og.alt"]!)}"/>`,
      `<meta name="twitter:title" content="${esc(strings["meta.landing.title"]!)}"/>`,
      `<meta name="twitter:description" content="${esc(desc)}"/>`,
      ld({ "@type": "WebSite", description: desc }),
      ld({ "@type": "Organization", name: "Polyglot" }),
      ld({ "@type": "WebApplication", description: desc }),
      "</head><body>",
      `<h1 aria-label="${esc(strings["landing.hero.title"]!)}"><span>Learn</span> <span>words</span></h1>`,
      `<p class="x">${esc(strings["landing.tagline"]!)}</p>`,
      "</body></html>",
    ].join("\n");
  }

  it("passes a page built from the approved strings", () => {
    expect(htmlReport(page(approved.strings.en), "en", approved)).toEqual([]);
  });

  it("fails a page with a stale title and names every place that carries it", () => {
    const stale = page(approved.strings.en, { title: "Polyglot: old title" });
    const failures = htmlReport(stale, "en", approved);
    expect(failures.length).toBeGreaterThan(0);
    expect(failures.map((f: { place: string }) => f.place)).toContain("title");
  });

  it("fails when a JSON-LD description, the alt or the h1 label is stale", () => {
    const strings = approved.strings.en;
    const html = page({ ...strings, "meta.landing.description": "old description" });
    const places = htmlReport(html, "en", approved).map((f: { place: string }) => f.place);
    expect(places).toEqual(expect.arrayContaining(["meta description", "ld+json description"]));
    const oldAlt = htmlReport(page({ ...strings, "meta.og.alt": "old" }), "en", approved).map((f: { place: string }) => f.place);
    expect(oldAlt).toContain("og:image:alt");
    const oldH1 = htmlReport(page({ ...strings, "landing.hero.title": "old." }), "en", approved).map((f: { place: string }) => f.place);
    expect(oldH1).toContain("h1 aria-label");
  });

  it("only checks the keys in scope", () => {
    const scopeA = { scope: "a", strings: { en: { "meta.landing.title": approved.strings.en["meta.landing.title"] } } };
    const html = page({ ...approved.strings.en, "landing.hero.title": "anything." });
    expect(htmlReport(html, "en", scopeA).map((f: { place: string }) => f.place)).not.toContain("h1 aria-label");
  });
});

describe("CLI", () => {
  const root = mkdtempSync(join(tmpdir(), "seo-copy-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  function run(args: string[]) {
    const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
    return { code: result.status, out: `${result.stdout}${result.stderr}` };
  }

  function writeDoc(name: string, marker: string, block: object): string {
    const path = join(root, name);
    writeFileSync(path, `# Doc\n\n<!-- seo-copy:${marker} -->\n\n\`\`\`json\n${JSON.stringify(block, null, 2)}\n\`\`\`\n`);
    return path;
  }

  const strings = Object.fromEntries(LOCALES.map((l) => [l, current(l)]));
  const targets = Object.fromEntries(LOCALES.map((l) => [l, CURRENT_TARGETS[l]]));

  it("prints PASS for each locale of a good block and exits 0", () => {
    const doc = writeDoc("good.md", "proposed", { targets, strings });
    const { code, out } = run(["--doc", doc, "--block", "proposed"]);
    expect(out).toContain("SEO-COPY vi PASS");
    expect(out).toContain("SEO-COPY en PASS");
    expect(out).toContain("SEO-COPY zh PASS");
    expect(code).toBe(0);
  });

  it("checks one locale with --locale", () => {
    const doc = writeDoc("one.md", "proposed", { targets, strings });
    const { out, code } = run(["--doc", doc, "--block", "proposed", "--locale", "vi"]);
    expect(out).toContain("SEO-COPY vi PASS");
    expect(out).not.toContain("SEO-COPY en");
    expect(code).toBe(0);
  });

  it("prints FAIL lines naming the key and rule and exits 1", () => {
    const bad = { ...strings, en: { ...strings.en, "landing.how.title": "Free flashcards!" } };
    const doc = writeDoc("bad.md", "proposed", { targets, strings: bad });
    const { out, code } = run(["--doc", doc, "--block", "proposed"]);
    expect(out).toContain("SEO-COPY en FAIL");
    expect(out).toContain("landing.how.title");
    expect(out).toContain("banned-term");
    expect(out).toContain("SEO-COPY vi PASS");
    expect(code).toBe(1);
  });

  it("exits 1 when the marker is missing", () => {
    const doc = writeDoc("wrong-marker.md", "approved", { scope: "a", targets, strings });
    const { out, code } = run(["--doc", doc, "--block", "proposed"]);
    expect(out).toContain("seo-copy:proposed");
    expect(code).toBe(1);
  });

  function writeCatalogs(dir: string, overrides: Record<string, Record<string, string>> = {}) {
    mkdirSync(dir, { recursive: true });
    for (const l of LOCALES) {
      const flat = { ...flatten(loadCatalog(l)), ...(overrides[l] ?? {}) };
      const nested: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(flat)) {
        const parts = key.split(".");
        let node = nested;
        for (const part of parts.slice(0, -1)) {
          node[part] = (node[part] as Record<string, unknown>) ?? {};
          node = node[part] as Record<string, unknown>;
        }
        node[parts[parts.length - 1]!] = value;
      }
      writeFileSync(join(dir, `${l}.json`), JSON.stringify(nested));
    }
  }

  it("--catalogs proves an applied catalog against the approved block and the baseline", () => {
    const approvedStrings = { en: { "meta.landing.title": "Polyglot: learn vocabulary in context" } };
    const doc = writeDoc("approved.md", "approved", {
      scope: "a",
      targets: { en: CURRENT_TARGETS.en },
      strings: approvedStrings,
    });
    const baseline = join(root, "baseline");
    const applied = join(root, "applied");
    const stale = join(root, "stale");
    writeCatalogs(baseline);
    writeCatalogs(applied, { en: { "meta.landing.title": "Polyglot: learn vocabulary in context" } });
    writeCatalogs(stale);

    const ok = run(["--catalogs", applied, "--baseline", baseline, "--doc", doc, "--locale", "en"]);
    expect(ok.out).toContain("SEO-APPLIED en PASS");
    expect(ok.code).toBe(0);

    const bad = run(["--catalogs", stale, "--baseline", baseline, "--doc", doc, "--locale", "en"]);
    expect(bad.out).toContain("SEO-APPLIED en FAIL");
    expect(bad.out).toContain("differs-from-approved");
    expect(bad.code).toBe(1);
  });

  it("--html proves a built page against the approved block", () => {
    const title = "Polyglot: learn vocabulary in context";
    const doc = writeDoc("approved-html.md", "approved", {
      scope: "a",
      targets: { en: CURRENT_TARGETS.en },
      strings: { en: { "meta.landing.title": title } },
    });
    const good = join(root, "good.html");
    const stale = join(root, "stale.html");
    const page = (t: string) =>
      `<html><head><title>${t}</title><meta property="og:title" content="${t}"/><meta name="twitter:title" content="${t}"/></head><body></body></html>`;
    writeFileSync(good, page(title));
    writeFileSync(stale, page("Polyglot: old"));

    const ok = run(["--html", good, "--locale", "en", "--doc", doc]);
    expect(ok.out).toContain("SEO-HTML en PASS");
    expect(ok.code).toBe(0);
    const bad = run(["--html", stale, "--locale", "en", "--doc", doc]);
    expect(bad.out).toContain("SEO-HTML en FAIL");
    expect(bad.code).toBe(1);
  });
});
