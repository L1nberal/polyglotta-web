import { describe, expect, it } from "vitest";
import {
  checkAnswer,
  diffAnswer,
  maxNearDistance,
  normalizeAnswer,
  osaDistance,
  preselectRating,
  stripMarks,
} from "@/features/study/answer-check";

describe("normalizeAnswer (D-05)", () => {
  it("applies NFC, trims, collapses whitespace and lower-cases", () => {
    expect(normalizeAnswer("  Học   Sinh ", "vi")).toBe("học sinh");
    expect(normalizeAnswer("học sinh", "vi")).toBe("học sinh");
  });

  it("maps typographic apostrophes to a straight one", () => {
    expect(normalizeAnswer("don’t", "en")).toBe("don't");
    expect(normalizeAnswer("don‘t", "en")).toBe("don't");
    expect(normalizeAnswer("donʼt", "en")).toBe("don't");
  });

  it("drops every space for Chinese only", () => {
    expect(normalizeAnswer(" 发 展 ", "zh")).toBe("发展");
    expect(normalizeAnswer("give up", "en")).toBe("give up");
  });
});

describe("stripMarks (D-06a)", () => {
  it("removes diacritics and maps đ to d", () => {
    expect(stripMarks("học sinh")).toBe("hoc sinh");
    expect(stripMarks("đi")).toBe("di");
    expect(stripMarks("Đà Nẵng")).toBe("Da Nang");
    expect(stripMarks("café")).toBe("cafe");
  });
});

describe("osaDistance", () => {
  it("counts a substitution, an insertion, a deletion and a transposition as one edit", () => {
    expect(osaDistance("went", "went")).toBe(0);
    expect(osaDistance("wont", "went")).toBe(1);
    expect(osaDistance("wen", "went")).toBe(1);
    expect(osaDistance("wentt", "went")).toBe(1);
    expect(osaDistance("wnet", "went")).toBe(1);
  });

  it("counts an Extension-B character once", () => {
    expect(osaDistance("\u{20BB7}a", "\u{20BB7}b")).toBe(1);
  });
});

describe("maxNearDistance (D-06 thresholds)", () => {
  it("allows 0, 1 and 2 edits for Latin and Vietnamese", () => {
    expect([1, 3].map((n) => maxNearDistance(n, "en"))).toEqual([0, 0]);
    expect([4, 8].map((n) => maxNearDistance(n, "vi"))).toEqual([1, 1]);
    expect([9, 20].map((n) => maxNearDistance(n, "en"))).toEqual([2, 2]);
  });

  it("allows 0 edits up to 3 characters and 1 from 4 for Chinese", () => {
    expect([1, 3].map((n) => maxNearDistance(n, "zh"))).toEqual([0, 0]);
    expect([4, 10].map((n) => maxNearDistance(n, "zh"))).toEqual([1, 1]);
  });
});

describe("checkAnswer", () => {
  const en = ["went", "go"];

  it("grades English answers against every accepted form", () => {
    expect(checkAnswer("went", en, "en").verdict).toBe("correct");
    expect(checkAnswer("Went ", en, "en").verdict).toBe("correct");
    expect(checkAnswer("go", en, "en")).toMatchObject({ verdict: "correct", expected: "go" });
    expect(checkAnswer("wnet", en, "en")).toMatchObject({ verdict: "near", nearReason: "typo" });
    expect(checkAnswer("wen", en, "en")).toMatchObject({ verdict: "near", nearReason: "typo" });
    expect(checkAnswer("wxyz", en, "en").verdict).toBe("wrong");
  });

  it("treats empty and whitespace-only input as skipped (D-10)", () => {
    expect(checkAnswer("", en, "en")).toMatchObject({ verdict: "skipped", expected: "went" });
    expect(checkAnswer("   ", en, "en").verdict).toBe("skipped");
    expect(checkAnswer("  \n ", ["发展"], "zh").verdict).toBe("skipped");
  });

  it("grades Vietnamese diacritic-only differences near with the accents reason (D-06a)", () => {
    const hocSinh = ["học sinh"];

    expect(checkAnswer("hoc sinh", hocSinh, "vi")).toMatchObject({
      verdict: "near",
      nearReason: "accents",
    });
    expect(checkAnswer("ma", ["má"], "vi")).toMatchObject({ verdict: "near", nearReason: "accents" });
    expect(checkAnswer("mà", ["má"], "vi")).toMatchObject({ verdict: "near", nearReason: "accents" });
    expect(checkAnswer("di", ["đi"], "vi")).toMatchObject({ verdict: "near", nearReason: "accents" });
    expect(checkAnswer("mx", ["má"], "vi").verdict).toBe("wrong");
  });

  it("accepts case, spacing and decomposed Vietnamese as correct", () => {
    expect(checkAnswer("học  sinh", ["học sinh"], "vi").verdict).toBe("correct");
    expect(checkAnswer("Học Sinh", ["học sinh"], "vi").verdict).toBe("correct");
    expect(checkAnswer("học sinh".normalize("NFD"), ["học sinh"], "vi").verdict).toBe("correct");
  });

  it("allows two edits for a long English word", () => {
    expect(checkAnswer("developmnet", ["development"], "en").verdict).toBe("near");
    expect(checkAnswer("developement", ["development"], "en").verdict).toBe("near");
    expect(checkAnswer("devlpmnt", ["development"], "en").verdict).toBe("wrong");
  });

  it("grades a partial multi-word answer by the same distance (D-08)", () => {
    expect(checkAnswer("give", ["give up"], "en").verdict).toBe("wrong");
    expect(checkAnswer("give u", ["give up"], "en").verdict).toBe("near");
  });

  it("grades Chinese by character, never accepting pinyin (D-07)", () => {
    expect(checkAnswer("发展", ["发展"], "zh").verdict).toBe("correct");
    expect(checkAnswer("发 展", ["发展"], "zh").verdict).toBe("correct");
    expect(checkAnswer("发达", ["发展"], "zh").verdict).toBe("wrong");
    expect(checkAnswer("发展中国", ["发展中国家"], "zh").verdict).toBe("near");
    expect(checkAnswer("fazhan", ["发展"], "zh").verdict).toBe("wrong");
  });

  it("does not apply the diacritic rule to Chinese", () => {
    expect(checkAnswer("é", ["e"], "zh").verdict).toBe("wrong");
  });

  it("treats a typographic apostrophe as the straight one", () => {
    expect(checkAnswer("don’t", ["don't"], "en").verdict).toBe("correct");
  });

  it("prefers a correct form over a near one, and the smaller distance among near forms", () => {
    expect(checkAnswer("go", ["gone", "go"], "en")).toMatchObject({ verdict: "correct", expected: "go" });
    expect(checkAnswer("wnet", ["wxnt", "went"], "en")).toMatchObject({ expected: "went" });
  });
});

describe("diffAnswer (D-06)", () => {
  const changedChars = (cells: Array<{ char: string; changed: boolean }>) =>
    cells.filter((cell) => cell.changed).map((cell) => cell.char);

  it("reports a transposition as two substitutions in both rows", () => {
    const diff = diffAnswer("wnet", "went", "en");

    expect(changedChars(diff.typed)).toEqual(["n", "e"]);
    expect(changedChars(diff.expected)).toEqual(["e", "n"]);
    expect(diff.changes).toEqual([
      { kind: "substitute", typed: "n", expected: "e" },
      { kind: "substitute", typed: "e", expected: "n" },
    ]);
  });

  it("reports a missing character", () => {
    const diff = diffAnswer("wen", "went", "en");

    expect(diff.changes).toEqual([{ kind: "missing", expected: "t" }]);
    expect(changedChars(diff.typed)).toEqual([]);
    expect(changedChars(diff.expected)).toEqual(["t"]);
  });

  it("reports an extra character", () => {
    const diff = diffAnswer("wentt", "went", "en");

    expect(diff.changes).toEqual([{ kind: "extra", typed: "t" }]);
    expect(changedChars(diff.typed)).toEqual(["t"]);
    expect(changedChars(diff.expected)).toEqual([]);
  });

  it("reports an accent difference as one substitution", () => {
    const diff = diffAnswer("hoc", "học", "vi");

    expect(diff.changes).toEqual([{ kind: "substitute", typed: "o", expected: "ọ" }]);
  });

  it("ignores case", () => {
    const diff = diffAnswer("Went", "went", "en");

    expect(diff.changes).toEqual([]);
    expect(diff.typed.map((cell) => cell.char).join("")).toBe("Went");
  });

  it("drops spaces for Chinese and keeps single spaces for other languages", () => {
    expect(diffAnswer("发 展", "发展", "zh").changes).toEqual([]);
    expect(diffAnswer("give  up", "give up", "en").changes).toEqual([]);
  });

  it("handles empty inputs", () => {
    expect(diffAnswer("", "go", "en").changes).toEqual([
      { kind: "missing", expected: "g" },
      { kind: "missing", expected: "o" },
    ]);
    expect(diffAnswer("go", "", "en").changes).toHaveLength(2);
  });
});

describe("preselectRating (D-09, D-04)", () => {
  it("maps each verdict to one rating and never to Easy", () => {
    expect(preselectRating("skipped", false)).toBe(1);
    expect(preselectRating("wrong", false)).toBe(1);
    expect(preselectRating("near", false)).toBe(2);
    expect(preselectRating("correct", false)).toBe(3);
  });

  it("caps a correct answer at Hard when the hint was used and keeps lower ratings", () => {
    expect(preselectRating("correct", true)).toBe(2);
    expect(preselectRating("wrong", true)).toBe(1);
    expect(preselectRating("near", true)).toBe(2);
    expect(preselectRating("skipped", true)).toBe(1);
  });

  it("never returns 4", () => {
    for (const verdict of ["correct", "near", "wrong", "skipped"] as const) {
      for (const hint of [true, false]) {
        expect(preselectRating(verdict, hint)).not.toBe(4);
      }
    }
  });
});
