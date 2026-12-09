import { describe, expect, it } from "vitest";
import { buildCloze } from "@/features/study/cloze";
import type { ClozeResult, ClozeSegment } from "@/features/study/cloze";

/**
 * D-01..D-03 — the pure cloze builder, proven on boundaries, repeated words,
 * multi-word items, Chinese, Unicode forms, metacharacters and the
 * meaning-only fallback. No React, no network.
 */

type Cloze = Extract<ClozeResult, { kind: "cloze" }>;

function cloze(result: ClozeResult): Cloze {
  expect(result.kind).toBe("cloze");

  return result as Cloze;
}

const blanks = (result: Cloze) =>
  result.segments.filter((segment): segment is Extract<ClozeSegment, { kind: "blank" }> => {
    return segment.kind === "blank";
  });

describe("buildCloze: candidates", () => {
  it("blanks the surface form and keeps the rest as text", () => {
    const result = cloze(
      buildCloze(
        { word: "go", lemma: "go", surface: "went", example: "She went to school yesterday." },
        "en",
      ),
    );

    expect(result.segments).toEqual([
      { kind: "text", text: "She " },
      { kind: "blank", text: "went", groups: [4] },
      { kind: "text", text: " to school yesterday." },
    ]);
    expect(result.acceptedAnswers).toEqual(expect.arrayContaining(["went", "go"]));
    expect(result.hintChar).toBe("w");
    expect(result.letterCount).toBe(4);
    expect(result.wordCount).toBe(1);
  });

  it("blanks every occurrence, case-insensitively, so a second one never leaks the answer", () => {
    const result = cloze(
      buildCloze(
        { word: "go", lemma: "go", surface: "went", example: "Went home, then she went out." },
        "en",
      ),
    );

    expect(blanks(result).map((blank) => blank.text)).toEqual(["Went", "went"]);
    expect(result.answer).toBe("Went");
    expect(result.segments.filter((segment) => segment.kind === "text")).toEqual([
      { kind: "text", text: " home, then she " },
      { kind: "text", text: " out." },
    ]);
  });

  it("falls back from a null surface to the display word", () => {
    const result = cloze(
      buildCloze({ word: "school", lemma: "school", surface: null, example: "A school day." }, "en"),
    );

    expect(result.answer).toBe("school");
  });

  it("falls back to the lemma when the surface and the display word are absent", () => {
    const result = cloze(
      buildCloze({ word: "Running", lemma: "run", surface: "ran", example: "Please run now." }, "en"),
    );

    expect(result.answer).toBe("run");
  });

  it("skips empty candidates", () => {
    const result = cloze(
      buildCloze({ word: "", lemma: "tea", surface: "  ", example: "Hot tea." }, "en"),
    );

    expect(result.answer).toBe("tea");
  });
});

describe("buildCloze: boundaries", () => {
  it("never matches a lemma inside another word", () => {
    const inside = buildCloze(
      { word: "go", lemma: "go", surface: null, example: "A good ago day." },
      "en",
    );

    expect(inside.kind).toBe("meaning-only");

    const alone = cloze(
      buildCloze({ word: "go", lemma: "go", surface: null, example: "Good, go ahead." }, "en"),
    );

    expect(blanks(alone).map((blank) => blank.text)).toEqual(["go"]);
  });

  it("does not match ma inside má (Vietnamese diacritics are letters)", () => {
    expect(
      buildCloze({ word: "ma", lemma: "ma", surface: null, example: "Má đi chợ." }, "vi").kind,
    ).toBe("meaning-only");

    const result = cloze(
      buildCloze({ word: "ma", lemma: "ma", surface: null, example: "Con ma và má." }, "vi"),
    );

    expect(blanks(result).map((blank) => blank.text)).toEqual(["ma"]);
  });

  it("matches digits as part of a word", () => {
    expect(
      buildCloze({ word: "a", lemma: "a", surface: null, example: "Take a1 now." }, "en").kind,
    ).toBe("meaning-only");
  });
});

describe("buildCloze: multi-word items", () => {
  it("groups the blank cells by word", () => {
    const result = cloze(
      buildCloze(
        { word: "give up", lemma: "give up", surface: null, example: "Don't give up now." },
        "en",
      ),
    );

    expect(blanks(result)[0]!.groups).toEqual([4, 2]);
    expect(result.letterCount).toBe(6);
    expect(result.wordCount).toBe(2);
  });

  it("groups Vietnamese words by syllable", () => {
    const result = cloze(
      buildCloze(
        { word: "học sinh", lemma: "học sinh", surface: null, example: "Tôi là học sinh." },
        "vi",
      ),
    );

    expect(blanks(result)[0]!.groups).toEqual([3, 4]);
  });

  it("matches the item across extra whitespace or a line break", () => {
    const result = cloze(
      buildCloze(
        { word: "give up", lemma: "give up", surface: null, example: "Never give  \n up." },
        "en",
      ),
    );

    expect(blanks(result)).toHaveLength(1);
    expect(blanks(result)[0]!.groups).toEqual([4, 2]);
  });
});

describe("buildCloze: Chinese", () => {
  it("matches a plain substring with no boundaries", () => {
    const result = cloze(
      buildCloze(
        { word: "发展", lemma: "发展", surface: null, example: "中国正在发展。" },
        "zh",
      ),
    );

    expect(result.segments).toEqual([
      { kind: "text", text: "中国正在" },
      { kind: "blank", text: "发展", groups: [2] },
      { kind: "text", text: "。" },
    ]);
    expect(result.hintChar).toBe("发");
  });

  it("counts a longer word as one group of its characters", () => {
    const result = cloze(
      buildCloze(
        { word: "发展中国家", lemma: "发展中国家", surface: null, example: "发展中国家需要帮助。" },
        "zh",
      ),
    );

    expect(blanks(result)[0]!.groups).toEqual([5]);
  });
});

describe("buildCloze: Unicode forms and metacharacters", () => {
  it("matches an NFD example against an NFC candidate", () => {
    const example = "Tôi thích má.".normalize("NFD");
    const result = cloze(buildCloze({ word: "má", lemma: "má", surface: null, example }, "vi"));

    expect(blanks(result)[0]!.text).toBe("má".normalize("NFC"));
    expect(result.acceptedAnswers).toEqual(["má".normalize("NFC")]);
  });

  it("matches an NFC example against an NFD candidate", () => {
    const result = cloze(
      buildCloze(
        { word: "má".normalize("NFD"), lemma: "má", surface: null, example: "Tôi thích má." },
        "vi",
      ),
    );

    expect(blanks(result)[0]!.text).toBe("má".normalize("NFC"));
  });

  it("matches regex metacharacters literally", () => {
    const plus = cloze(
      buildCloze({ word: "c++", lemma: "c++", surface: null, example: "I write c++ daily." }, "en"),
    );

    expect(blanks(plus)[0]!.text).toBe("c++");

    const dot = buildCloze({ word: "a.b", lemma: "a.b", surface: null, example: "Say axb now." }, "en");

    expect(dot.kind).toBe("meaning-only");

    const parens = cloze(
      buildCloze(
        { word: "(x)", lemma: "(x)", surface: null, example: "Use (x) here." },
        "en",
      ),
    );

    expect(blanks(parens)[0]!.text).toBe("(x)");
  });

  it("does not throw on a lone backslash or bracket", () => {
    expect(() =>
      buildCloze({ word: "[", lemma: "\\", surface: null, example: "plain text" }, "en"),
    ).not.toThrow();
  });
});

describe("buildCloze: meaning-only fallback (D-03)", () => {
  it("returns meaning-only for a null example with deduplicated answers", () => {
    const result = buildCloze({ word: "go", lemma: "go", surface: "went", example: null }, "en");

    expect(result).toEqual({
      kind: "meaning-only",
      acceptedAnswers: ["go", "went"],
      hintChar: "g",
    });
  });

  it("returns meaning-only when no candidate occurs in the example", () => {
    const result = buildCloze(
      { word: "go", lemma: "go", surface: "went", example: "Nothing here." },
      "en",
    );

    expect(result.kind).toBe("meaning-only");
    expect(result.acceptedAnswers).toEqual(["go", "went"]);
    expect(result.hintChar).toBe("g");
  });

  it("takes the first code point of a Chinese display word as the hint", () => {
    const result = buildCloze({ word: "发展", lemma: "发展", surface: null, example: null }, "zh");

    expect(result).toEqual({ kind: "meaning-only", acceptedAnswers: ["发展"], hintChar: "发" });
  });
});

describe("buildCloze: English inflected-form fallback (G-04-6)", () => {
  const intensify = "…even as intensifying US-China rivalry threatens to divide the world.";

  it("blanks the inflected form met in the example when the surface is null", () => {
    const result = cloze(
      buildCloze(
        { word: "intensify", lemma: "intensify", surface: null, example: intensify },
        "en",
      ),
    );

    expect(blanks(result)).toEqual([{ kind: "blank", text: "intensifying", groups: [12] }]);
    expect(result.answer).toBe("intensifying");
    expect(result.hintChar).toBe("i");
    expect(result.letterCount).toBe(12);
    expect(result.wordCount).toBe(1);
    expect(result.acceptedAnswers).toEqual(expect.arrayContaining(["intensifying", "intensify"]));
    expect(
      result.segments.map((segment) => (segment.kind === "text" ? segment.text : "_")).join(""),
    ).toBe("…even as _ US-China rivalry threatens to divide the world.");
  });

  it("still blanks a stored surface through the exact path (the cloze cannot refute it)", () => {
    const result = cloze(
      buildCloze({ word: "intensify", lemma: "intensify", surface: "as", example: intensify }, "en"),
    );

    expect(blanks(result).map((blank) => blank.text)).toEqual(["as"]);
  });

  it("skips a blank surface and falls back to the inflected form", () => {
    const result = cloze(
      buildCloze({ word: "intensify", lemma: "intensify", surface: "  ", example: intensify }, "en"),
    );

    expect(result.answer).toBe("intensifying");
  });

  it("blanks every distinct inflected form at every occurrence", () => {
    const result = cloze(
      buildCloze(
        { word: "run", lemma: "run", surface: "ran", example: "She was running and then she runs." },
        "en",
      ),
    );

    expect(blanks(result).map((blank) => blank.text)).toEqual(["running", "runs"]);
    expect(result.answer).toBe("running");
    expect(result.acceptedAnswers).toEqual(expect.arrayContaining(["running", "runs", "run"]));
    expect(result.segments.filter((segment) => segment.kind === "text")).toEqual([
      { kind: "text", text: "She was " },
      { kind: "text", text: " and then she " },
      { kind: "text", text: "." },
    ]);
  });

  it("stays meaning-only when only look-alike words occur", () => {
    expect(
      buildCloze({ word: "go", lemma: "go", surface: null, example: "A good ago day." }, "en").kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "be", lemma: "be", surface: null, example: "The best bees." }, "en").kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "the", lemma: "the", surface: null, example: "then a thing" }, "en").kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "teach", lemma: "teach", surface: null, example: "The teacher taught him." }, "en")
        .kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "win", lemma: "win", surface: null, example: "The wind is strong." }, "en").kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "carry", lemma: "carry", surface: null, example: "The carrier left." }, "en").kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "bake", lemma: "bake", surface: null, example: "The baker smiled." }, "en").kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "have", lemma: "have", surface: null, example: "A safe haven." }, "en").kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "bee", lemma: "bee", surface: null, example: "A human being." }, "en").kind,
    ).toBe("meaning-only");
  });

  it("blanks regular forms restored by WR-06 and IN-09", () => {
    const cases: [string, string, string][] = [
      ["spicy", "It was the spiciest dish.", "spiciest"],
      ["prove", "A proven method.", "proven"],
      ["cute", "A cuter dog.", "cuter"],
      ["use", "She is using it.", "using"],
    ];

    for (const [lemma, example, form] of cases) {
      const result = cloze(buildCloze({ word: lemma, lemma, surface: null, example }, "en"));

      expect(blanks(result).map((blank) => blank.text), lemma).toEqual([form]);
      expect(result.answer, lemma).toBe(form);
    }
  });

  it("is English-only: vi never inflects, zh keeps the substring path", () => {
    expect(
      buildCloze({ word: "ban", lemma: "ban", surface: null, example: "Các bans nhạc." }, "vi").kind,
    ).toBe("meaning-only");

    const zh = cloze(
      buildCloze({ word: "学习", lemma: "学习", surface: null, example: "学习者" }, "zh"),
    );

    expect(blanks(zh).map((blank) => blank.text)).toEqual(["学习"]);
  });

  it("stays meaning-only for a null or empty example and ignores empty bases", () => {
    expect(
      buildCloze({ word: "intensify", lemma: "intensify", surface: null, example: null }, "en").kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "intensify", lemma: "intensify", surface: null, example: "" }, "en").kind,
    ).toBe("meaning-only");
    expect(
      buildCloze({ word: "", lemma: "", surface: null, example: "Plain words here." }, "en").kind,
    ).toBe("meaning-only");
  });

  it("blanks a multi-word item in full, groups per word (D-08)", () => {
    const result = cloze(
      buildCloze(
        { word: "give up", lemma: "give up", surface: null, example: "She is giving up now." },
        "en",
      ),
    );

    expect(blanks(result)).toEqual([{ kind: "blank", text: "giving up", groups: [6, 2] }]);
    expect(result.acceptedAnswers).toEqual(expect.arrayContaining(["giving up", "give up"]));
    expect(result.letterCount).toBe(8);
    expect(result.wordCount).toBe(2);
  });

  it("blanks the inflected word inside a multi-word proper item", () => {
    const result = cloze(
      buildCloze(
        {
          word: "Prime Minister",
          lemma: "Prime Minister",
          surface: null,
          example: "Two Prime Ministers met.",
        },
        "en",
      ),
    );

    expect(blanks(result)).toEqual([{ kind: "blank", text: "Prime Ministers", groups: [5, 9] }]);
  });

  it("matches a multi-word item across a line break but not across punctuation", () => {
    const wrapped = cloze(
      buildCloze(
        { word: "give up", lemma: "give up", surface: null, example: "She is giving \n up now." },
        "en",
      ),
    );

    expect(blanks(wrapped)[0]!.groups).toEqual([6, 2]);
    expect(
      buildCloze(
        { word: "give up", lemma: "give up", surface: null, example: "She is giving, up now." },
        "en",
      ).kind,
    ).toBe("meaning-only");
  });

  it("leaves an irregular form of a multi-word item meaning-only", () => {
    expect(
      buildCloze(
        { word: "give up", lemma: "give up", surface: null, example: "She gave up." },
        "en",
      ).kind,
    ).toBe("meaning-only");
  });

  it("never leaves a second inflected form visible", () => {
    const result = cloze(
      buildCloze(
        { word: "deploy", lemma: "deploy", surface: null, example: "Deployed now, deploys later." },
        "en",
      ),
    );
    const visible = result.segments
      .map((segment) => (segment.kind === "text" ? segment.text : ""))
      .join(" ");

    expect(visible).not.toMatch(/deploy/i);
  });
});
