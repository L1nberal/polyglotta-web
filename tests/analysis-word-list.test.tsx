// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import { WordListPanel } from "@/features/analysis/WordListPanel";
import {
  CEFR_BADGE_CLASSES,
  CefrBadge,
  HSK_BADGE_CLASSES,
  LEVEL_BADGE_CLASSES,
} from "@/features/analysis/CefrBadge";
import { CEFR_LEVELS, HSK_LEVELS, POS_ORDER } from "@/features/analysis/types";
import type { AnalysisEntry, AnalysisResult, Occurrence } from "@/features/analysis/types";

vi.mock("@/features/analysis/analysis-api", () => ({
  API_URL: "http://localhost:4000",
  postAnalysis: vi.fn(),
}));

import { postAnalysis } from "@/features/analysis/analysis-api";
import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";

const postAnalysisMock = postAnalysis as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

afterEach(() => {
  cleanup();
  postAnalysisMock.mockReset();
});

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

function renderPanel(entries: AnalysisEntry[], locale = "en") {
  return render(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      <WordListPanel entries={entries} selected={new Set<number>()} onToggle={() => undefined} />
    </NextIntlClientProvider>,
  );
}

function groupHeadings(): string[] {
  return screen.queryAllByRole("heading", { level: 3 }).map((heading) => heading.textContent ?? "");
}

describe("WordListPanel grouping (SCAN-05, UI E4 populated)", () => {
  const entries = [
    entry(0, "walk", "verb", "A1"),
    entry(1, "dog", "noun", "A1"),
    entry(2, "produce", "verb", "A2"),
    entry(3, "quick", "adjective", "B1"),
    entry(4, "produce", "noun", "C1"),
    entry(5, "the", "determiner", "A1", { stop: true, meaning: null }),
    entry(6, "cat", "noun", "A1"),
  ];

  it("renders headings only for non-empty groups, in the fixed part-of-speech order", () => {
    renderPanel(entries);

    expect(groupHeadings()).toEqual(["Nouns", "Verbs", "Adjectives"]);
  });

  it("keeps first-occurrence (entry id) order inside a group", () => {
    renderPanel(entries);

    const nouns = screen.getByRole("heading", { level: 3, name: "Nouns" }).closest("section")!;
    const lemmas = within(nouns)
      .getAllByRole("listitem")
      .map((item) => item.querySelector("[data-lemma]")?.textContent);

    expect(lemmas).toEqual(["dog", "produce", "cat"]);
  });

  it("lists each sense as its own row with its own level badge", () => {
    renderPanel(entries);

    const verbs = screen.getByRole("heading", { level: 3, name: "Verbs" }).closest("section")!;
    const nouns = screen.getByRole("heading", { level: 3, name: "Nouns" }).closest("section")!;

    const verbProduce = within(verbs)
      .getAllByRole("listitem")
      .find((item) => item.textContent?.includes("produce"))!;
    const nounProduce = within(nouns)
      .getAllByRole("listitem")
      .find((item) => item.textContent?.includes("produce"))!;

    expect(within(verbProduce).getByRole("img", { name: "Level A2" }).textContent).toBe("A2");
    expect(within(nounProduce).getByRole("img", { name: "Level C1" }).textContent).toBe("C1");
  });

  it("never lists a stopword entry in any group", () => {
    renderPanel(entries);

    expect(screen.queryByText("the")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Determiners" })).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
  });

  it("shows the count beside the title using plural copy", () => {
    renderPanel(entries);

    expect(screen.getByText("Words")).toBeTruthy();
    expect(screen.getByText("6 words")).toBeTruthy();

    cleanup();
    renderPanel([entry(0, "dog", "noun", "A1")]);
    expect(screen.getByText("1 word")).toBeTruthy();
  });

  it("emits groups in POS_ORDER for every part of speech", () => {
    const reversed = [...POS_ORDER]
      .reverse()
      .map((pos, index) => entry(index, `w-${pos}`, pos, "A1"));
    renderPanel(reversed);

    const expected = POS_ORDER.map((pos) => en[`analysis.pos.${pos}`]);

    expect(groupHeadings()).toEqual(expected);
  });
});

describe("WordListPanel partial and empty states (UI E4)", () => {
  it("omits a null phonetic and keeps a null-meaning row with its badge", () => {
    renderPanel([
      entry(0, "dog", "noun", "A1", { phonetic: null, meaning: null }),
      entry(1, "cat", "noun", "A2", { phonetic: "/kæt/" }),
    ]);

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);

    expect(items[0]!.querySelector("[data-phonetic]")).toBeNull();
    expect(within(items[0]!).getByRole("img", { name: "Level A1" })).toBeTruthy();
    expect(items[0]!.querySelector("[data-meaning]")).toBeNull();

    expect(items[1]!.querySelector("[data-phonetic]")?.textContent).toBe("/kæt/");
    expect(items[1]!.querySelector("[data-meaning]")?.textContent).toBe("meaning of cat");
  });

  it("shows the empty state with no groups and no call to action when every entry is a stopword", () => {
    renderPanel([
      entry(0, "the", "determiner", "A1", { stop: true }),
      entry(1, "and", "conjunction", "A1", { stop: true }),
    ]);

    expect(screen.getByRole("heading", { name: en["analysis.emptyWordsTitle"] })).toBeTruthy();
    expect(screen.getByText(en["analysis.emptyWordsBody"])).toBeTruthy();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("uses the empty state for zero entries", () => {
    renderPanel([]);

    expect(screen.getByText(en["analysis.emptyWordsBody"])).toBeTruthy();
  });

  it("renders 400 non-stopword rows without pagination", () => {
    const many = Array.from({ length: 400 }, (_, index) =>
      entry(index, `word${index}`, POS_ORDER[index % 3]!, "B1"),
    );
    renderPanel(many);

    expect(screen.getAllByRole("listitem")).toHaveLength(400);
    expect(screen.getByText("400 words")).toBeTruthy();
  });

  it("renders model text as text, never as markup", () => {
    renderPanel([
      entry(0, "<img src=x onerror=alert(1)>", "noun", "A1", {
        meaning: "<b>bold</b>",
        phonetic: "<i>/x/</i>",
      }),
    ]);

    expect(document.querySelector("img")).toBeNull();
    expect(document.querySelector("b")).toBeNull();
    expect(document.querySelector("i")).toBeNull();
    expect(screen.getByText("<b>bold</b>")).toBeTruthy();
  });

  it("localizes group headings (vi)", () => {
    renderPanel([entry(0, "dog", "noun", "A1"), entry(1, "run", "verb", "A1")], "vi");

    const vi = flatten(loadCatalog("vi"));
    expect(groupHeadings()).toEqual([vi["analysis.pos.noun"], vi["analysis.pos.verb"]]);
  });
});

describe("CefrBadge", () => {
  it("prints the level text and takes its accessible name from the caller", () => {
    render(<CefrBadge level="B2" label="Level B2" />);

    const badge = screen.getByRole("img", { name: "Level B2" });
    expect(badge.textContent).toBe("B2");
  });

  it("exports one class entry per CEFR level", () => {
    expect(Object.keys(CEFR_BADGE_CLASSES).sort()).toEqual([...CEFR_LEVELS].sort());
  });

  it("exports one HSK class entry per HSK level and a combined map of both scales", () => {
    expect(Object.keys(HSK_BADGE_CLASSES).sort()).toEqual([...HSK_LEVELS].sort());
    expect(Object.keys(LEVEL_BADGE_CLASSES).sort()).toEqual(
      [...CEFR_LEVELS, ...HSK_LEVELS].sort(),
    );
  });

  it("prints an HSK value as HSK n and ignores an unknown value's classes", () => {
    render(
      <>
        <CefrBadge level="hsk2" label="Level HSK 2" />
        <CefrBadge level={"zz9" as NonNullable<AnalysisEntry["cefr"]>} label="Level zz9" />
      </>,
    );

    expect(screen.getByRole("img", { name: "Level HSK 2" }).textContent).toBe("HSK 2");
    const unknown = screen.getByRole("img", { name: "Level zz9" });
    expect(unknown.textContent).toBe("zz9");
    expect(unknown.className).not.toContain("cefr-");
  });
});

describe("WordListPanel HSK levels (G-05-4)", () => {
  it("shows HSK badges and labels from the stored values of a Chinese result", () => {
    renderPanel([entry(0, "你好", "noun", "hsk3"), entry(1, "熟能生巧", "noun", "hsk7-9")], "en");

    const hsk3 = screen.getByRole("img", { name: "Level HSK 3" });
    expect(hsk3.textContent).toBe("HSK 3");

    const advanced = screen.getByRole("img", { name: "Level HSK 7–9" });
    expect(advanced.textContent).toBe("HSK 7–9");
    expect(advanced.className).toContain("bg-cefr-c-fill");
    expect(advanced.className).toContain("border-cefr-c2");
  });

  it("keeps a CEFR value on an old Chinese row as a CEFR badge", () => {
    renderPanel([entry(0, "你好", "noun", "B1")], "zh");

    const badge = screen.getByRole("img", { name: "等级 B1" });
    expect(badge.textContent).toBe("B1");
  });

  it("names a CEFR badge exactly as before in a Chinese result", () => {
    renderPanel([entry(0, "你好", "noun", "B1")], "en");

    expect(screen.getByRole("img", { name: "Level B1" }).textContent).toBe("B1");
  });
});

describe("AnalysisWorkspace result view (SCAN-07, D-04)", () => {
  const PASSAGE = "The dog and the cat run.";

  function workspaceResult(entries: AnalysisEntry[], occurrenceEntryIds: number[]): AnalysisResult {
    const occurrences: Occurrence[] = [];
    let cursor = 0;
    const words = PASSAGE.replace(".", "").split(" ");

    words.forEach((word, index) => {
      const start = PASSAGE.indexOf(word, cursor);
      occurrences.push({ start, end: start + word.length, entryId: occurrenceEntryIds[index]! });
      cursor = start + word.length;
    });

    return {
      analysisId: "a".repeat(64),
      text: PASSAGE,
      targetLanguage: "en",
      nativeLanguage: "vi",
      entries,
      occurrences,
    };
  }

  function renderWorkspace() {
    return render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <AnalysisWorkspace targetLanguage="en" targetName="English" />
      </NextIntlClientProvider>,
    );
  }

  async function scan(result: AnalysisResult) {
    postAnalysisMock.mockResolvedValue({ ok: true, result });
    renderWorkspace();
    fireEvent.change(screen.getByLabelText("Passage in English"), {
      target: { value: "x".repeat(25) },
    });
    fireEvent.click(screen.getByRole("button", { name: en["analysis.scan"] }));
    await screen.findByRole("heading", { level: 1, name: en["analysis.resultTitle"] });
  }

  it("keeps stopwords out of the list but in the passage", async () => {
    const entries = [
      entry(0, "the", "determiner", "A1", { stop: true }),
      entry(1, "dog", "noun", "A1"),
      entry(2, "and", "conjunction", "A1", { stop: true }),
      entry(3, "cat", "noun", "A1"),
      entry(4, "run", "verb", "A1"),
    ];
    await scan(workspaceResult(entries, [0, 1, 2, 0, 3, 4].slice(0, 6)));

    const buttons = document.querySelectorAll("button[data-entry-id]");
    expect(buttons.length).toBeGreaterThan(0);
    expect(document.querySelector("button[data-entry-id='0']")).toBeTruthy();
    expect(document.querySelector("button[data-entry-id='2']")).toBeTruthy();

    expect(groupHeadings()).toEqual(["Nouns", "Verbs"]);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("shows the empty words state while the passage words stay buttons when all are stopwords", async () => {
    const entries = [
      entry(0, "the", "determiner", "A1", { stop: true }),
      entry(1, "and", "conjunction", "A1", { stop: true }),
    ];
    await scan(workspaceResult(entries, [0, 0, 1, 0, 0, 0]));

    expect(screen.getByRole("heading", { name: en["analysis.emptyWordsTitle"] })).toBeTruthy();
    expect(screen.getByText(en["analysis.emptyWordsBody"])).toBeTruthy();
    expect(document.querySelectorAll("section")).toHaveLength(0);
    expect(document.querySelectorAll("button[data-entry-id]").length).toBeGreaterThan(0);
  });
});
