// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import { CefrBadge } from "@/features/analysis/CefrBadge";
import { CefrLegend } from "@/features/analysis/CefrLegend";
import { PASSAGE_WORD_CLASSES, PassagePanel } from "@/features/analysis/PassagePanel";
import { CEFR_LEVELS } from "@/features/analysis/types";
import type { AnalysisEntry, AnalysisResult, Occurrence } from "@/features/analysis/types";

const en = flatten(loadCatalog("en"));

afterEach(cleanup);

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

const TEXT = "The farmers sell zeal and food.";
const ENTRIES: AnalysisEntry[] = [
  entry(0, "the", "determiner", "A1", { stop: true, meaning: null }),
  entry(1, "farmer", "noun", "A1"),
  entry(2, "sell", "verb", "B1"),
  entry(3, "zeal", "noun", "C2"),
  entry(4, "food", "noun", "A2"),
];
const WORDS = [
  { surface: "The", entryId: 0 },
  { surface: "farmers", entryId: 1 },
  { surface: "sell", entryId: 2 },
  { surface: "zeal", entryId: 3 },
  { surface: "food", entryId: 4 },
];

function buildResult(): AnalysisResult {
  const occurrences: Occurrence[] = [];
  let cursor = 0;

  for (const word of WORDS) {
    const start = TEXT.indexOf(word.surface, cursor);
    occurrences.push({
      start,
      end: start + word.surface.length,
      entryId: word.entryId,
    });
    cursor = start + word.surface.length;
  }

  return {
    analysisId: "a".repeat(64),
    text: TEXT,
    targetLanguage: "en",
    nativeLanguage: "vi",
    entries: ENTRIES,
    occurrences,
  };
}

/** Holds a selection so toggling re-renders the panel like the workspace does. */
function Harness({ initial = [] as number[] }) {
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set(initial));

  return (
    <PassagePanel
      result={buildResult()}
      selected={selected}
      onToggle={(entryId) =>
        setSelected((current) => {
          const next = new Set(current);
          if (next.has(entryId)) next.delete(entryId);
          else next.add(entryId);
          return next;
        })
      }
    />
  );
}

function renderPanel(initial: number[] = [], locale = "en") {
  return render(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      <Harness initial={initial} />
    </NextIntlClientProvider>,
  );
}

function words(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>("button[data-entry-id]"));
}

function word(surface: string): HTMLButtonElement {
  const found = words().find((button) => button.textContent === surface);
  if (!found) throw new Error(`no word ${surface}`);
  return found;
}

function focus(button: HTMLElement) {
  act(() => button.focus());
}

describe("CefrLegend (D-09)", () => {
  it("renders the lead-in, six level tokens and the dotted common-word sample", () => {
    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <CefrLegend />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(en["analysis.legend"])).toBeTruthy();
    for (const level of CEFR_LEVELS) expect(screen.getByText(level)).toBeTruthy();

    const common = screen.getByText(en["analysis.legendCommon"]);
    expect(common.className).toContain("decoration-dotted");
  });
});

describe("passage word states (D-09)", () => {
  it("colors the underline by level: A1 and C2 carry different level classes", () => {
    renderPanel();

    expect(word("farmers").className).toContain("decoration-cefr-a1");
    expect(word("zeal").className).toContain("decoration-cefr-c2");
    expect(word("farmers").className).not.toContain("decoration-cefr-c2");
    expect(word("sell").className).toContain("decoration-cefr-b1");
    expect(word("farmers").className).toContain("decoration-2");
  });

  it("underlines a stopword with a dotted muted line instead of a level color", () => {
    renderPanel();

    const the = word("The");
    expect(the.className).toContain("decoration-dotted");
    expect(the.className).not.toMatch(/decoration-cefr-/);
  });

  it("adds ring-1 and a 10% primary fill when selected, and keeps the underline", () => {
    renderPanel([1, 0]);

    expect(word("farmers").className).toContain("ring-1");
    expect(word("farmers").className).toContain("bg-primary/10");
    expect(word("farmers").className).toContain("decoration-cefr-a1");
    expect(word("The").className).toContain("bg-primary/10");
    expect(word("The").className).toContain("decoration-dotted");
    expect(word("sell").className).not.toContain("ring-1");
  });

  it("never changes font weight with state", () => {
    renderPanel([1]);

    expect(JSON.stringify(PASSAGE_WORD_CLASSES)).not.toMatch(/font-/);
    for (const button of words()) expect(button.className).not.toMatch(/font-/);
  });

  it("fills on hover and rings on keyboard focus", () => {
    renderPanel();

    expect(word("sell").className).toContain("hover:bg-muted");
    expect(word("sell").className).toContain("focus-visible:ring-3");
  });

  it("keeps the level in every accessible name", () => {
    renderPanel();

    expect(word("zeal").getAttribute("aria-label")).toContain("level C2");
    expect(word("The").getAttribute("aria-label")).toContain("level A1");
  });
});

describe("WordDetailStrip (D-09)", () => {
  it("shows the hint when nothing is focused", () => {
    renderPanel();

    expect(screen.getByText(en["analysis.stripHint"])).toBeTruthy();
  });

  it("shows word, POS, level and meaning for the focused word, then the hint again on blur", () => {
    renderPanel();

    focus(word("farmers"));
    expect(screen.getByText("farmers - noun - Level A1 - meaning of farmer")).toBeTruthy();
    expect(screen.queryByText(en["analysis.stripHint"])).toBeNull();

    act(() => word("farmers").blur());
    expect(screen.getByText(en["analysis.stripHint"])).toBeTruthy();
  });

  it("omits a missing meaning from the strip", () => {
    renderPanel();

    focus(word("The"));
    expect(screen.getByText("The - determiner - Level A1")).toBeTruthy();
  });

  it("follows the pointer and keeps the last tapped word", () => {
    renderPanel();

    fireEvent.pointerOver(word("zeal"));
    expect(screen.getByText("zeal - noun - Level C2 - meaning of zeal")).toBeTruthy();

    fireEvent.pointerOut(word("zeal"), { pointerType: "mouse" });
    expect(screen.getByText(en["analysis.stripHint"])).toBeTruthy();

    fireEvent.click(word("sell"));
    fireEvent.pointerOut(word("sell"), { pointerType: "touch" });
    expect(screen.getByText("sell - verb - Level B1 - meaning of sell")).toBeTruthy();
  });

  it("is not a live region", () => {
    renderPanel();

    const strip = screen.getByText(en["analysis.stripHint"]);
    expect(strip.closest("[aria-live]")).toBeNull();
    expect(strip.closest("[role='status']")).toBeNull();
    expect(strip.closest("[role='alert']")).toBeNull();
  });
});

describe("roving tabindex and arrow-key navigation", () => {
  it("makes the passage one Tab stop: a labeled group with exactly one word at tabIndex 0", () => {
    renderPanel();

    const group = screen.getByRole("group", { name: en["analysis.passage"] });
    expect(within(group).getAllByRole("button")).toHaveLength(5);
    expect(words().filter((button) => button.tabIndex === 0)).toHaveLength(1);
    expect(words()[0]!.tabIndex).toBe(0);
  });

  it("moves focus with ArrowRight, ArrowLeft, ArrowDown, ArrowUp, Home and End", () => {
    renderPanel();
    const all = words();

    focus(all[0]!);
    fireEvent.keyDown(all[0]!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(all[1]);

    fireEvent.keyDown(all[1]!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(all[2]);

    fireEvent.keyDown(all[2]!, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(all[1]);

    fireEvent.keyDown(all[1]!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(all[0]);

    fireEvent.keyDown(all[0]!, { key: "End" });
    expect(document.activeElement).toBe(all[4]);

    fireEvent.keyDown(all[4]!, { key: "Home" });
    expect(document.activeElement).toBe(all[0]);
  });

  it("does not run past either end", () => {
    renderPanel();
    const all = words();

    focus(all[0]!);
    fireEvent.keyDown(all[0]!, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(all[0]);

    focus(all[4]!);
    fireEvent.keyDown(all[4]!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(all[4]);
  });

  it("moves the single tab stop to the last focused word", () => {
    renderPanel();
    const all = words();

    focus(all[3]!);

    expect(all.filter((button) => button.tabIndex === 0)).toEqual([all[3]]);
  });

  it("toggles the focused word with the native button click", () => {
    renderPanel();

    focus(word("sell"));
    fireEvent.click(word("sell"));
    expect(word("sell").getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(word("sell"));
    expect(word("sell").getAttribute("aria-pressed")).toBe("false");
  });
});

describe("HSK results in the passage view (G-05-4)", () => {
  const ZH_TEXT = "我喜欢学习汉语和成语";
  const ZH_WORDS = [
    { surface: "我", entryId: 0 },
    { surface: "学习", entryId: 1 },
    { surface: "汉语", entryId: 2 },
    { surface: "成语", entryId: 3 },
  ];

  function zhResult(levels: AnalysisEntry["cefr"][]): AnalysisResult {
    const entries = [
      entry(0, "我", "pronoun", levels[0]!),
      entry(1, "学习", "noun", levels[1]!),
      entry(2, "汉语", "noun", levels[2]!),
      entry(3, "成语", "noun", levels[3]!),
    ];
    const occurrences: Occurrence[] = [];
    let cursor = 0;

    for (const w of ZH_WORDS) {
      const start = ZH_TEXT.indexOf(w.surface, cursor);
      occurrences.push({ start, end: start + w.surface.length, entryId: w.entryId });
      cursor = start + w.surface.length;
    }

    return {
      analysisId: "b".repeat(64),
      text: ZH_TEXT,
      targetLanguage: "zh",
      nativeLanguage: "en",
      entries,
      occurrences,
    };
  }

  function renderZh(result: AnalysisResult) {
    return render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <PassagePanel result={result} selected={new Set<number>()} onToggle={() => undefined} />
      </NextIntlClientProvider>,
    );
  }

  it("shows the three HSK stages in the legend and none of A1 to C2", () => {
    renderZh(zhResult(["hsk2", "hsk5", "hsk7-9", "hsk2"]));

    expect(screen.getByText("HSK 1–3")).toBeTruthy();
    expect(screen.getByText("HSK 4–6")).toBeTruthy();
    expect(screen.getByText("HSK 7–9")).toBeTruthy();
    expect(screen.getByText(en["analysis.legendCommon"])).toBeTruthy();
    for (const level of CEFR_LEVELS) expect(screen.queryByText(level)).toBeNull();
  });

  it("colors each passage word by its HSK stage", () => {
    renderZh(zhResult(["hsk2", "hsk5", "hsk7-9", "hsk2"]));

    expect(word("我").className).toContain("decoration-cefr-a2");
    expect(word("学习").className).toContain("decoration-cefr-b2");
    expect(word("汉语").className).toContain("decoration-cefr-c2");
  });

  it("puts the displayed HSK level in each accessible name", () => {
    renderZh(zhResult(["hsk2", "hsk5", "hsk7-9", "hsk2"]));

    expect(word("汉语").getAttribute("aria-label")).toMatch(/level HSK 7–9$/);
    expect(word("学习").getAttribute("aria-label")).toContain("level HSK 5");
  });

  it("shows the HSK level in the detail strip for the focused word", () => {
    renderZh(zhResult(["hsk2", "hsk5", "hsk7-9", "hsk2"]));

    focus(word("学习"));
    expect(screen.getByText("学习 - noun - Level HSK 5 - meaning of 学习")).toBeTruthy();
  });

  it("keeps the six CEFR legend items, classes and strip for a Chinese result stored with CEFR", () => {
    renderZh(zhResult(["A1", "B1", "C2", "B1"]));

    for (const level of CEFR_LEVELS) expect(screen.getByText(level)).toBeTruthy();
    expect(screen.queryByText("HSK 1–3")).toBeNull();
    expect(word("我").className).toContain("decoration-cefr-a1");
    expect(word("学习").className).toContain("decoration-cefr-b1");

    focus(word("学习"));
    expect(screen.getByText("学习 - noun - Level B1 - meaning of 学习")).toBeTruthy();
  });

  it("adds no class for an unknown stored level", () => {
    renderZh(zhResult(["zz9" as AnalysisEntry["cefr"], "hsk5", "hsk7-9", "hsk2"]));

    expect(word("我").className).not.toMatch(/decoration-cefr-/);
    expect(word("我").getAttribute("aria-label")).toContain("level zz9");
  });
});

describe("CefrBadge level colors (D-09)", () => {
  it("carries the B1 band fill, text and border classes and still prints the level", () => {
    render(<CefrBadge level="B1" label="Level B1" />);

    const badge = screen.getByRole("img", { name: "Level B1" });
    expect(badge.textContent).toBe("B1");
    expect(badge.className).toContain("bg-cefr-b-fill");
    expect(badge.className).toContain("text-cefr-b-text");
    expect(badge.className).toContain("border-cefr-b1");
  });

  it("uses a different band for A and C levels", () => {
    render(
      <>
        <CefrBadge level="A2" label="Level A2" />
        <CefrBadge level="C1" label="Level C1" />
      </>,
    );

    expect(screen.getByRole("img", { name: "Level A2" }).className).toContain("bg-cefr-a-fill");
    expect(screen.getByRole("img", { name: "Level C1" }).className).toContain("bg-cefr-c-fill");
  });
});
