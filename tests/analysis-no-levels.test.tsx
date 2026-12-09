// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import { CefrLegend } from "@/features/analysis/CefrLegend";
import { PassagePanel } from "@/features/analysis/PassagePanel";
import { WordListPanel } from "@/features/analysis/WordListPanel";
import { hasLevels, resultLevelScale } from "@/features/analysis/levels";
import type { AnalysisEntry, AnalysisResult } from "@/features/analysis/types";

afterEach(cleanup);

const en = flatten(loadCatalog("en"));

function entry(
  id: number,
  lemma: string,
  pos: AnalysisEntry["pos"],
  cefr: AnalysisEntry["cefr"],
  overrides: Partial<AnalysisEntry> = {},
): AnalysisEntry {
  return {
    id,
    lemma,
    surface: lemma,
    pos,
    cefr,
    stop: false,
    meaning: `meaning of ${lemma}`,
    phonetic: null,
    example: null,
    ...overrides,
  };
}

const TEXT = "Cats run a Paris";

/** One noun, one verb, one stop word and one name, with every level set to `level`. */
function entriesWith(level: AnalysisEntry["cefr"]): AnalysisEntry[] {
  return [
    entry(0, "Cats", "noun", level),
    entry(1, "run", "verb", level),
    entry(2, "a", "determiner", level, { stop: true, meaning: null }),
    entry(3, "Paris", "noun", level, { proper: true, meaning: "Paris (city)" }),
  ];
}

function resultWith(entries: AnalysisEntry[]): AnalysisResult {
  const words = [
    { surface: "Cats", entryId: 0 },
    { surface: "run", entryId: 1 },
    { surface: "a", entryId: 2 },
    { surface: "Paris", entryId: 3 },
  ];
  let cursor = 0;
  const occurrences = words.map((word) => {
    const start = TEXT.indexOf(word.surface, cursor);
    cursor = start + word.surface.length;
    return { start, end: cursor, entryId: word.entryId };
  });

  return {
    analysisId: "d".repeat(64),
    text: TEXT,
    targetLanguage: "en",
    nativeLanguage: "vi",
    entries,
    occurrences,
  };
}

function provider(locale: string, children: React.ReactNode) {
  return (
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
}

function renderPassage(entries: AnalysisEntry[], locale = "en") {
  return render(
    provider(
      locale,
      <PassagePanel result={resultWith(entries)} selected={new Set<number>()} onToggle={() => undefined} />,
    ),
  );
}

function renderList(entries: AnalysisEntry[], alreadyIds: ReadonlySet<number> = new Set()) {
  return render(
    provider(
      "en",
      <WordListPanel
        entries={entries}
        selected={new Set<number>()}
        alreadyIds={alreadyIds}
        onToggle={() => undefined}
      />,
    ),
  );
}

/** The passage word button whose visible text is `text`. */
function passageWord(text: string): HTMLElement {
  const button = Array.from(document.querySelectorAll<HTMLElement>("button[data-entry-id]")).find(
    (node) => node.textContent === text,
  );
  if (!button) throw new Error(`no passage word ${text}`);
  return button;
}

describe("hasLevels and resultLevelScale", () => {
  it("is false when every entry level is null", () => {
    expect(hasLevels(entriesWith(null))).toBe(false);
    expect(hasLevels([])).toBe(false);
  });

  it("is true when one entry carries a CEFR value", () => {
    expect(hasLevels([entry(0, "a", "noun", null), entry(1, "b", "noun", "B1")])).toBe(true);
  });

  it("is true when one entry carries an HSK value", () => {
    expect(hasLevels([entry(0, "a", "noun", "hsk3")])).toBe(true);
  });

  it("reads an all-null result as the CEFR scale without throwing", () => {
    expect(resultLevelScale(entriesWith(null))).toBe("cefr");
    expect(resultLevelScale([entry(0, "a", "noun", null), entry(1, "b", "noun", "hsk4")])).toBe("hsk");
  });
});

describe("Words panel with no levels (G-05-12)", () => {
  it("renders no level badge on any row", () => {
    renderList(entriesWith(null));

    expect(screen.queryAllByRole("img", { name: /^Level / })).toHaveLength(0);
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });

  it("gives the Saved badge the right edge when the row has no badge", () => {
    renderList(entriesWith(null), new Set([0]));

    const badge = screen.getByText(en["analysis.badgeAlready"]);
    expect(badge.className).toContain("ml-auto");
  });

  it("keeps the level badge and the badge-free ml-auto rule off when levels exist", () => {
    renderList(entriesWith("B1"), new Set([0]));

    expect(screen.getAllByRole("img", { name: /^Level B1/ }).length).toBeGreaterThan(0);
    expect(screen.getByText(en["analysis.badgeAlready"]).className).not.toContain("ml-auto");
  });
});

describe("Passage with no levels (G-05-12)", () => {
  it("marks a vocabulary word with the neutral solid underline and no level colour", () => {
    renderPassage(entriesWith(null));

    const noun = passageWord("Cats");
    expect(noun.className).toContain("decoration-2");
    expect(noun.className).toContain("decoration-muted-foreground");
    expect(noun.className).not.toMatch(/decoration-cefr-/);
    expect(noun.className).not.toContain("decoration-dotted");
    expect(noun.className).not.toContain("decoration-dashed");
  });

  it("keeps the dotted mark on a common word and the dashed mark on a name", () => {
    renderPassage(entriesWith(null));

    expect(passageWord("a").className).toContain("decoration-dotted");
    expect(passageWord("a").className).not.toMatch(/decoration-cefr-/);
    expect(passageWord("Paris").className).toContain("decoration-dashed");
    expect(passageWord("Paris").getAttribute("aria-label")).toBe("Paris, name");
  });

  it("names a word by its word and part of speech only, with no level", () => {
    renderPassage(entriesWith(null));

    expect(passageWord("Cats").getAttribute("aria-label")).toBe("Cats, noun");
    expect(passageWord("run").getAttribute("aria-label")).toBe("run, verb");
  });

  it("names a word without a level in vi and zh", () => {
    renderPassage(entriesWith(null), "vi");
    expect(passageWord("Cats").getAttribute("aria-label")).toBe("Cats, danh từ");
    expect(passageWord("Cats").getAttribute("aria-label")).not.toContain("cấp độ");
    cleanup();

    renderPassage(entriesWith(null), "zh");
    expect(passageWord("Cats").getAttribute("aria-label")).toBe("Cats，名词");
    expect(passageWord("Cats").getAttribute("aria-label")).not.toContain("等级");
  });

  it("renders a result with levels exactly as before: B1 colour and the level in the name", () => {
    renderPassage(entriesWith("B1"));

    expect(passageWord("Cats").className).toContain("decoration-cefr-b1");
    expect(passageWord("Cats").className).not.toContain("decoration-muted-foreground");
    expect(passageWord("Cats").getAttribute("aria-label")).toBe("Cats, noun, level B1");
  });
});

describe("Legend and strip with no levels (G-05-12)", () => {
  it("shows no level lead-in and no level sample in the legend", () => {
    renderPassage(entriesWith(null));

    expect(screen.queryByText(en["analysis.legend"])).toBeNull();
    for (const level of ["A1", "A2", "B1", "B2", "C1", "C2"]) {
      expect(screen.queryByText(level)).toBeNull();
    }
    expect(screen.queryByText(/HSK/)).toBeNull();
  });

  it("keeps the Common word sample, and the Name sample when the passage has a name", () => {
    renderPassage(entriesWith(null));

    expect(screen.getByText(en["analysis.legendCommon"]).className).toContain("decoration-dotted");
    expect(screen.getByText(en["analysis.nameTag"]).className).toContain("decoration-dashed");
  });

  it("drops the Name sample when the passage has no name", () => {
    renderPassage(entriesWith(null).filter((item) => item.proper !== true));

    expect(screen.getByText(en["analysis.legendCommon"])).toBeTruthy();
    expect(screen.queryByText(en["analysis.nameTag"])).toBeNull();
  });

  it("reads the idle strip hint without a level", () => {
    renderPassage(entriesWith(null));

    expect(screen.getByText(en["analysis.stripHintNoLevel"])).toBeTruthy();
    expect(screen.queryByText(en["analysis.stripHint"])).toBeNull();
  });

  it("reads an active word as word, part of speech and meaning, and a name as word and Name", () => {
    renderPassage(entriesWith(null));

    fireEvent.pointerOver(passageWord("Cats"));
    expect(screen.getByText("Cats - noun - meaning of Cats")).toBeTruthy();

    fireEvent.pointerOver(passageWord("Paris"));
    expect(screen.getByText("Paris - Name")).toBeTruthy();
  });

  it("keeps the six-level legend, lead-in and level strip text when levels exist", () => {
    renderPassage(entriesWith("B1"));

    expect(screen.getByText(en["analysis.legend"])).toBeTruthy();
    expect(screen.getByText("A1")).toBeTruthy();
    expect(screen.getByText("C2")).toBeTruthy();
    expect(screen.getByText(en["analysis.stripHint"])).toBeTruthy();

    fireEvent.pointerOver(passageWord("Cats"));
    expect(screen.getByText("Cats - noun - Level B1 - meaning of Cats")).toBeTruthy();
  });

  it("keeps the three-stage HSK legend when an entry carries an HSK value", () => {
    renderPassage(entriesWith("hsk3"));

    expect(screen.getByText("HSK 1–3")).toBeTruthy();
    expect(screen.getByText("HSK 7–9")).toBeTruthy();
  });

  it("renders the legend component without level samples when showLevels is false", () => {
    render(provider("en", <CefrLegend showLevels={false} showName />));

    expect(screen.queryByText(en["analysis.legend"])).toBeNull();
    expect(screen.queryByText("A1")).toBeNull();
    expect(screen.getByText(en["analysis.legendCommon"])).toBeTruthy();
    expect(screen.getByText(en["analysis.nameTag"])).toBeTruthy();
  });
});
