// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import { initialSelection, selectionReducer } from "@/features/analysis/selectionReducer";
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

type Word = { surface: string; entry: number };

function entry(
  id: number,
  lemma: string,
  pos: AnalysisEntry["pos"],
  cefr: AnalysisEntry["cefr"],
  stop = false,
): AnalysisEntry {
  return {
    id,
    lemma,
    surface: lemma,
    pos,
    cefr,
    stop,
    meaning: `meaning of ${lemma}`,
    phonetic: null,
    example: null,
  };
}

function fixture(
  text: string,
  language: "en" | "zh",
  entries: AnalysisEntry[],
  words: Word[],
): AnalysisResult {
  const occurrences: Occurrence[] = [];
  let cursor = 0;

  for (const word of words) {
    const start = text.indexOf(word.surface, cursor);
    occurrences.push({
      start,
      end: start + word.surface.length,
      entryId: word.entry,
    });
    cursor = start + word.surface.length;
  }

  return {
    analysisId: "a".repeat(64),
    text,
    targetLanguage: language,
    nativeLanguage: "vi",
    entries,
    occurrences,
  };
}

/** "the" is a stopword (id 0); "dog" appears twice (id 1). */
const ENGLISH = fixture(
  "The dog chased the dog home.",
  "en",
  [
    entry(0, "the", "determiner", "A1", true),
    entry(1, "dog", "noun", "A1"),
    entry(2, "chase", "verb", "A2"),
    entry(3, "home", "noun", "A1"),
  ],
  [
    { surface: "The", entry: 0 },
    { surface: "dog", entry: 1 },
    { surface: "chased", entry: 2 },
    { surface: "the", entry: 0 },
    { surface: "dog", entry: 1 },
    { surface: "home", entry: 3 },
  ],
);

/** Two touching words with no separator. */
const CHINESE = fixture(
  "我们学习中文。",
  "zh",
  [
    entry(0, "我们", "pronoun", "A1"),
    entry(1, "学习", "verb", "A1"),
    entry(2, "中文", "noun", "A1"),
  ],
  [
    { surface: "我们", entry: 0 },
    { surface: "学习", entry: 1 },
    { surface: "中文", entry: 2 },
  ],
);

async function scan(result: AnalysisResult) {
  postAnalysisMock.mockResolvedValue({ ok: true, result });
  render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <AnalysisWorkspace targetLanguage={result.targetLanguage} targetName="Target" />
    </NextIntlClientProvider>,
  );
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "x".repeat(25) },
  });
  fireEvent.click(screen.getByRole("button", { name: en["analysis.scan"] }));
  await screen.findByRole("heading", {
    level: 1,
    name: en["analysis.resultTitle"],
  });
}

function passageWords(entryId: number): HTMLButtonElement[] {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>(`button[data-entry-id='${entryId}']`),
  );
}

function listRow(lemma: string): HTMLButtonElement {
  const row = Array.from(document.querySelectorAll("li button")).find(
    (button) => button.querySelector("[data-lemma]")?.textContent === lemma,
  );
  if (!row) throw new Error(`no list row for ${lemma}`);
  return row as HTMLButtonElement;
}

function pressed(button: Element): string | null {
  return button.getAttribute("aria-pressed");
}

function countText(): string {
  const bar = screen
    .getAllByRole("status")
    .find((node) => /selected/i.test(node.textContent ?? ""));
  return bar?.textContent ?? "";
}

describe("selectionReducer (SCAN-06)", () => {
  it("toggling the same id twice is the identity", () => {
    const once = selectionReducer(initialSelection, {
      type: "toggle",
      entryId: 4,
    });
    expect([...once]).toEqual([4]);

    const twice = selectionReducer(once, { type: "toggle", entryId: 4 });
    expect([...twice]).toEqual([]);
  });

  it("does not mutate the previous state", () => {
    const first = selectionReducer(initialSelection, {
      type: "toggle",
      entryId: 1,
    });
    selectionReducer(first, { type: "toggle", entryId: 2 });

    expect([...first]).toEqual([1]);
    expect(initialSelection.size).toBe(0);
  });

  it("holds a set independent of click order", () => {
    const ab = [3, 1, 2].reduce<ReadonlySet<number>>(
      (state, entryId) => selectionReducer(state, { type: "toggle", entryId }),
      initialSelection,
    );
    const ba = [2, 1, 3].reduce<ReadonlySet<number>>(
      (state, entryId) => selectionReducer(state, { type: "toggle", entryId }),
      initialSelection,
    );

    expect([...ab].sort()).toEqual([...ba].sort());
  });

  it("clear and reset return an empty set", () => {
    const filled = selectionReducer(initialSelection, {
      type: "toggle",
      entryId: 1,
    });

    expect(selectionReducer(filled, { type: "clear" }).size).toBe(0);
    expect(selectionReducer(filled, { type: "reset" }).size).toBe(0);
  });
});

describe("shared selection between passage and list (SCAN-06)", () => {
  it("selecting in the passage presses every occurrence and the list row and counts one entry", async () => {
    await scan(ENGLISH);

    expect(countText()).toBe("No words selected");

    fireEvent.click(passageWords(1)[0]!);

    expect(passageWords(1).map(pressed)).toEqual(["true", "true"]);
    expect(pressed(listRow("dog"))).toBe("true");
    expect(pressed(listRow("home"))).toBe("false");
    expect(countText()).toBe("1 word selected");
  });

  it("deselecting from the list clears every occurrence", async () => {
    await scan(ENGLISH);

    fireEvent.click(passageWords(1)[1]!);
    fireEvent.click(listRow("dog"));

    expect(passageWords(1).map(pressed)).toEqual(["false", "false"]);
    expect(pressed(listRow("dog"))).toBe("false");
    expect(countText()).toBe("No words selected");
  });

  it("selecting from the list presses the passage occurrences", async () => {
    await scan(ENGLISH);

    fireEvent.click(listRow("chase"));

    expect(passageWords(2).map(pressed)).toEqual(["true"]);
    expect(countText()).toBe("1 word selected");
  });

  it("clicking the same word twice returns it to unselected", async () => {
    await scan(ENGLISH);

    fireEvent.click(passageWords(3)[0]!);
    fireEvent.click(passageWords(3)[0]!);

    expect(pressed(passageWords(3)[0]!)).toBe("false");
    expect(pressed(listRow("home"))).toBe("false");
    expect(countText()).toBe("No words selected");
  });

  it("counts several entries and ignores click order", async () => {
    await scan(ENGLISH);

    fireEvent.click(listRow("home"));
    fireEvent.click(passageWords(1)[0]!);

    expect(countText()).toBe("2 words selected");
  });

  it("Clear selection empties the set and hides itself", async () => {
    await scan(ENGLISH);
    const clear = en["analysis.clearSelection"];

    expect(screen.queryByRole("button", { name: clear })).toBeNull();

    fireEvent.click(passageWords(1)[0]!);
    fireEvent.click(listRow("home"));
    fireEvent.click(screen.getByRole("button", { name: clear }));

    expect(countText()).toBe("No words selected");
    expect(screen.queryByRole("button", { name: clear })).toBeNull();
    expect(passageWords(1).map(pressed)).toEqual(["false", "false"]);
    expect(pressed(listRow("home"))).toBe("false");
  });

  it("starts empty again after Scan new text and a fresh scan", async () => {
    await scan(ENGLISH);

    fireEvent.click(passageWords(1)[0]!);
    fireEvent.click(screen.getByRole("button", { name: en["analysis.scanNew"] }));
    fireEvent.click(screen.getByRole("button", { name: en["analysis.scan"] }));
    await screen.findByRole("heading", {
      level: 1,
      name: en["analysis.resultTitle"],
    });

    expect(countText()).toBe("No words selected");
    expect(passageWords(1).map(pressed)).toEqual(["false", "false"]);
  });
});

describe("touching words (SCAN-06 adjacency)", () => {
  it("renders touching Chinese words as separate buttons and toggles only the clicked one", async () => {
    await scan(CHINESE);

    const words = Array.from(document.querySelectorAll<HTMLButtonElement>("button[data-entry-id]"));
    expect(words.map((word) => word.textContent)).toEqual(["我们", "学习", "中文"]);

    fireEvent.click(words[0]!);

    expect(pressed(words[0]!)).toBe("true");
    expect(pressed(words[1]!)).toBe("false");
    expect(pressed(words[2]!)).toBe("false");
  });
});

describe("stopword selection (SCAN-07, D-04)", () => {
  it("lists a selected stopword in Selected common words and deselects it from there", async () => {
    await scan(ENGLISH);
    const group = en["analysis.pos.selectedCommon"];

    expect(screen.queryByRole("heading", { level: 3, name: group })).toBeNull();

    fireEvent.click(passageWords(0)[0]!);

    const heading = screen.getByRole("heading", { level: 3, name: group });
    const section = heading.closest("section")!;
    expect(within(section).getByText("the")).toBeTruthy();
    expect(passageWords(0).map(pressed)).toEqual(["true", "true"]);
    expect(countText()).toBe("1 word selected");

    fireEvent.click(listRow("the"));

    expect(screen.queryByRole("heading", { level: 3, name: group })).toBeNull();
    expect(passageWords(0).map(pressed)).toEqual(["false", "false"]);
    expect(countText()).toBe("No words selected");
  });

  it("places Selected common words after every POS group and keeps recognized words out of it", async () => {
    await scan(ENGLISH);

    fireEvent.click(passageWords(0)[0]!);
    fireEvent.click(passageWords(1)[0]!);

    const headings = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(["Nouns", "Verbs", en["analysis.pos.selectedCommon"]]);

    const section = screen
      .getByRole("heading", {
        level: 3,
        name: en["analysis.pos.selectedCommon"],
      })
      .closest("section")!;
    expect(within(section).queryByText("dog")).toBeNull();
  });

  it("never lists an unselected stopword", async () => {
    await scan(ENGLISH);

    expect(screen.queryByRole("heading", { name: en["analysis.pos.determiner"] })).toBeNull();
    expect(document.querySelectorAll("li")).toHaveLength(3);
  });
});

describe("zero-entry result (SCAN-06 empty)", () => {
  it("renders the passage as plain text with no word buttons and a zero count", async () => {
    await scan(fixture("Nothing recognizable in here.", "en", [], []));

    expect(document.querySelectorAll("button[data-entry-id]")).toHaveLength(0);
    expect(document.querySelector("p[lang='en']")?.textContent).toBe(
      "Nothing recognizable in here.",
    );
    expect(countText()).toBe("No words selected");
    expect(screen.queryByRole("button", { name: en["analysis.clearSelection"] })).toBeNull();
  });
});
