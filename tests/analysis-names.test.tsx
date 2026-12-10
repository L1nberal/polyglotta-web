// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import { PassagePanel } from "@/features/analysis/PassagePanel";
import { ResultView } from "@/features/analysis/ResultView";
import { WordListPanel } from "@/features/analysis/WordListPanel";
import type { AnalysisEntry, AnalysisResult, Occurrence } from "@/features/analysis/types";

vi.mock("@/features/analysis/analysis-api", () => ({
  API_URL: "http://localhost:4000",
  postAnalysis: vi.fn(),
  saveWords: vi.fn(),
  fetchPresentIds: vi.fn(),
}));

import { fetchPresentIds, postAnalysis, saveWords } from "@/features/analysis/analysis-api";
import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";
import { CollectionChoiceProvider } from "@/features/analysis/CollectionChoiceContext";
import type { CollectionSummary } from "@/features/collections/types";

const postAnalysisMock = postAnalysis as unknown as ReturnType<typeof vi.fn>;
const saveWordsMock = saveWords as unknown as ReturnType<typeof vi.fn>;
const presentMock = fetchPresentIds as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

beforeEach(() => {
  presentMock.mockResolvedValue({ ok: true, entryIds: [] });
});

afterEach(() => {
  cleanup();
  postAnalysisMock.mockReset();
  saveWordsMock.mockReset();
  presentMock.mockReset();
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

const TEXT = "Prime Minister Lawrence Wong said Singapore wants a market.";

/** Prime Minister is a title (proper false); Lawrence Wong and Singapore are names. */
const ENTRIES: AnalysisEntry[] = [
  entry(0, "Prime Minister", "noun", "B2", { proper: false }),
  entry(1, "Lawrence Wong", "noun", "B2", { proper: true, meaning: "Lawrence Wong (person)" }),
  entry(2, "Singapore", "noun", "A2", { proper: true, meaning: "Singapore (country)" }),
  entry(3, "say", "verb", "A1"),
  entry(4, "want", "verb", "A1"),
  entry(5, "a", "determiner", "A1", { stop: true, meaning: null }),
  entry(6, "market", "noun", "A2"),
  // Flagged both proper and stop: a name wins.
  entry(7, "Acme", "noun", "A1", { proper: true, stop: true, meaning: "Acme (brand)" }),
];

const WORDS = [
  { surface: "Prime Minister", entryId: 0 },
  { surface: "Lawrence Wong", entryId: 1 },
  { surface: "said", entryId: 3 },
  { surface: "Singapore", entryId: 2 },
  { surface: "wants", entryId: 4 },
  { surface: "a", entryId: 5 },
  { surface: "market", entryId: 6 },
];

function buildResult(entries: AnalysisEntry[] = ENTRIES, analysisId = "c".repeat(64)): AnalysisResult {
  const occurrences: Occurrence[] = [];
  let cursor = 0;

  for (const word of WORDS) {
    const start = TEXT.indexOf(word.surface, cursor);
    occurrences.push({ start, end: start + word.surface.length, entryId: word.entryId });
    cursor = start + word.surface.length;
  }

  return {
    analysisId,
    text: TEXT,
    targetLanguage: "en",
    nativeLanguage: "vi",
    entries,
    occurrences: occurrences.filter((occurrence) => entries[occurrence.entryId] !== undefined),
  };
}

function provider(locale: string, children: React.ReactNode) {
  return (
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
}

function renderPanel(
  entries: AnalysisEntry[],
  locale = "en",
  onToggle: (entryId: number) => void = () => undefined,
) {
  return render(
    provider(
      locale,
      <WordListPanel entries={entries} selected={new Set<number>()} onToggle={onToggle} />,
    ),
  );
}

function section(heading: string): HTMLElement {
  const h3 = screen.getByRole("heading", { level: 3, name: heading });
  const parent = h3.closest("section");
  if (!parent) throw new Error(`no section for ${heading}`);
  return parent;
}

function lemmasIn(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("[data-lemma]")).map((node) => node.textContent ?? "");
}

function groupHeadings(): string[] {
  return screen.queryAllByRole("heading", { level: 3 }).map((heading) => heading.textContent ?? "");
}

describe("Names group in the Words panel (G-05-1b)", () => {
  it("lists names in their own Names section after the part-of-speech groups", () => {
    renderPanel(ENTRIES);

    expect(groupHeadings()).toEqual(["Nouns", "Verbs", "Names"]);
    expect(lemmasIn(section("Names"))).toEqual(["Lawrence Wong", "Singapore", "Acme"]);
  });

  it("keeps names out of every part-of-speech group", () => {
    renderPanel(ENTRIES);

    expect(lemmasIn(section("Nouns"))).toEqual(["Prime Minister", "market"]);
    expect(lemmasIn(section("Verbs"))).toEqual(["say", "want"]);
  });

  it("treats an entry flagged both proper and stop as a name", () => {
    renderPanel(ENTRIES);

    expect(lemmasIn(section("Names"))).toContain("Acme");
    expect(screen.queryByRole("heading", { level: 3, name: "Selected common words" })).toBeNull();
  });

  it("shows a name row without a level badge or a meaning", () => {
    renderPanel(ENTRIES);

    const names = section("Names");

    expect(within(names).queryAllByRole("img")).toHaveLength(0);
    expect(screen.queryByText("Lawrence Wong (person)")).toBeNull();
    expect(screen.queryByText("Singapore (country)")).toBeNull();
    expect(names.querySelector("[data-meaning]")).toBeNull();
    for (const button of Array.from(names.querySelectorAll("button"))) {
      expect(button.getAttribute("aria-describedby")).toBeNull();
    }
    // A word row keeps its badge and meaning.
    expect(within(section("Nouns")).getAllByRole("img").length).toBeGreaterThan(0);
    expect(screen.getByText("meaning of market")).toBeTruthy();
  });

  it("keeps the phonetic of a name when present", () => {
    renderPanel([
      entry(0, "北京", "noun", "hsk1", { proper: true, phonetic: "Běijīng", meaning: "Beijing" }),
    ]);

    expect(within(section("Names")).getByText("Běijīng")).toBeTruthy();
    expect(screen.queryByText("Beijing")).toBeNull();
  });

  it("counts vocabulary words only: names and common words are excluded", () => {
    renderPanel(ENTRIES);

    expect(screen.getByText("4 words")).toBeTruthy();
  });

  it("shows only the Names section, not the empty-words message, for a result of only names", () => {
    renderPanel([
      entry(0, "Singapore", "noun", "A2", { proper: true }),
      entry(1, "Lawrence Wong", "noun", "B2", { proper: true }),
    ]);

    expect(groupHeadings()).toEqual(["Names"]);
    expect(screen.queryByText(en["analysis.emptyWordsTitle"]!)).toBeNull();
    expect(screen.getByText("0 words")).toBeTruthy();
  });

  it("still shows the empty-words message when there are neither words nor names", () => {
    renderPanel([entry(0, "a", "determiner", "A1", { stop: true, meaning: null })]);

    expect(screen.getByText(en["analysis.emptyWordsTitle"]!)).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 3, name: "Names" })).toBeNull();
  });

  it("renders exactly the existing grouping when no entry has a proper field", () => {
    renderPanel([
      entry(0, "walk", "verb", "A1"),
      entry(1, "dog", "noun", "A1"),
      entry(2, "the", "determiner", "A1", { stop: true, meaning: null }),
    ]);

    expect(groupHeadings()).toEqual(["Nouns", "Verbs"]);
    expect(screen.getByText("2 words")).toBeTruthy();
  });

  it("localizes the Names heading in vi and zh", () => {
    renderPanel(ENTRIES, "vi");
    expect(screen.getByRole("heading", { level: 3, name: "Tên riêng" })).toBeTruthy();
    cleanup();

    renderPanel(ENTRIES, "zh");
    expect(screen.getByRole("heading", { level: 3, name: "专有名词" })).toBeTruthy();
  });
});

describe("name rows stay selectable (G-05-1b)", () => {
  function Harness({ onToggle }: { onToggle: (entryId: number) => void }) {
    const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());

    return (
      <WordListPanel
        entries={ENTRIES}
        selected={selected}
        onToggle={(entryId) => {
          onToggle(entryId);
          setSelected((current) => {
            const next = new Set(current);
            if (next.has(entryId)) next.delete(entryId);
            else next.add(entryId);
            return next;
          });
        }}
      />
    );
  }

  it("toggles a name row and reports its entry id", () => {
    const onToggle = vi.fn();
    render(provider("en", <Harness onToggle={onToggle} />));

    const row = within(section("Names")).getByText("Singapore").closest("button")!;
    expect(row.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(row);

    expect(onToggle).toHaveBeenCalledWith(2);
    expect(row.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(row);
    expect(row.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("Words tab count (G-05-1b)", () => {
  it("counts vocabulary words only", () => {
    render(
      provider(
        "en",
        <ResultView result={buildResult()} selected={new Set<number>()} onToggle={() => undefined} />,
      ),
    );

    expect(screen.getByRole("tab", { name: "Words (4)" })).toBeTruthy();
    expect(screen.getByText("4 words")).toBeTruthy();
  });
});

describe("through the workspace (G-05-1b)", () => {
  const DEFAULT_ID = "11111111-1111-4111-8111-111111111111";
  const COLLECTIONS: CollectionSummary[] = [
    {
      id: DEFAULT_ID,
      name: null,
      isDefault: true,
      cardCount: 0,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    },
  ];
  const RESULT = buildResult();

  async function scan() {
    postAnalysisMock.mockResolvedValue({ ok: true, result: RESULT });
    render(
      provider(
        "en",
        <CollectionChoiceProvider collections={COLLECTIONS}>
          <AnalysisWorkspace targetLanguage="en" targetName="English" />
        </CollectionChoiceProvider>,
      ),
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "x".repeat(25) } });
    fireEvent.click(screen.getByRole("button", { name: en["analysis.scan"]! }));
    await screen.findByRole("heading", { level: 1, name: en["analysis.resultTitle"]! });
  }

  function passageWord(entryId: number): HTMLButtonElement {
    const word = document.querySelector<HTMLButtonElement>(`button[data-entry-id='${entryId}']`);
    if (!word) throw new Error(`no passage word for entry ${entryId}`);
    return word;
  }

  it("announces the word count without the names", async () => {
    await scan();

    expect(screen.getByText("Analysis ready: 4 words found.").getAttribute("role")).toBe("status");
  });

  it("saves a selected name by its entry id", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [2] });
    await scan();

    fireEvent.click(passageWord(2));
    const save = document.querySelector<HTMLButtonElement>("button[data-variant='default']");
    if (!save) throw new Error("no Save words button");
    fireEvent.click(save);

    await waitFor(() => expect(saveWordsMock).toHaveBeenCalledTimes(1));
    expect(saveWordsMock).toHaveBeenCalledWith(DEFAULT_ID, RESULT.analysisId, [2], RESULT.entries.length);
  });
});

describe("names in the passage (G-05-1b)", () => {
  function renderPassage(
    locale = "en",
    props: { savedIds?: ReadonlySet<number>; result?: AnalysisResult } = {},
  ) {
    return render(
      provider(
        locale,
        <PassagePanel
          result={props.result ?? buildResult()}
          selected={new Set<number>()}
          savedIds={props.savedIds}
          collectionName="My words"
          onToggle={() => undefined}
        />,
      ),
    );
  }

  function passageWord(entryId: number): HTMLButtonElement {
    const word = document.querySelector<HTMLButtonElement>(`button[data-entry-id='${entryId}']`);
    if (!word) throw new Error(`no passage word for entry ${entryId}`);
    return word;
  }

  it("marks a name with a dashed muted underline and never a level colour", () => {
    renderPassage();

    const className = passageWord(2).className;

    expect(className).toContain("decoration-dashed");
    expect(className).toContain("decoration-muted-foreground");
    expect(className).not.toMatch(/decoration-cefr-/);
    // A vocabulary word keeps its level underline.
    expect(passageWord(6).className).toMatch(/decoration-cefr-/);
    expect(passageWord(6).className).not.toContain("decoration-dashed");
  });

  it("names the passage word 'Singapore, name', with the saved state appended", () => {
    renderPassage();
    expect(passageWord(2).getAttribute("aria-label")).toBe("Singapore, name");
    cleanup();

    renderPassage("en", { savedIds: new Set([2]) });
    expect(passageWord(2).getAttribute("aria-label")).toBe("Singapore, name, Saved");
  });

  it("shows 'Singapore - Name' in the strip, with no part of speech, level or meaning", () => {
    renderPassage();

    fireEvent.focus(passageWord(2));

    const strip = screen.getByText("Singapore - Name");
    expect(strip.textContent).toBe("Singapore - Name");
    expect(screen.queryByText(/Singapore \(country\)/)).toBeNull();
  });

  it("keeps the saved hint in the strip for a saved name", () => {
    renderPassage("en", { savedIds: new Set([2]) });

    fireEvent.focus(passageWord(2));

    expect(screen.getByText(/Singapore - Name/).textContent).toContain("Saved to My words");
  });

  it("selects the same entry the Names row shows as selected", () => {
    function Harness() {
      const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());

      return (
        <ResultView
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
    render(provider("en", <Harness />));

    fireEvent.click(passageWord(2));

    const row = within(section("Names")).getByText("Singapore").closest("button")!;
    expect(row.getAttribute("aria-pressed")).toBe("true");
    expect(passageWord(2).getAttribute("aria-pressed")).toBe("true");
  });

  it("shows a dashed Name sample in the legend only when the passage has a name", () => {
    renderPassage();

    const sample = screen.getByText("Name");
    expect(sample.className).toContain("decoration-dashed");
    expect(sample.className).toContain("decoration-muted-foreground");
    cleanup();

    renderPassage("en", {
      result: buildResult([
        entry(0, "Prime Minister", "noun", "B2"),
        entry(1, "say", "verb", "A1"),
      ]),
    });
    expect(screen.queryByText("Name")).toBeNull();
  });

  it("localizes the accessible name, the strip and the legend sample in vi", () => {
    renderPassage("vi");

    expect(passageWord(2).getAttribute("aria-label")).toBe("Singapore, tên riêng");
    expect(screen.getByText("Tên riêng")).toBeTruthy();
    fireEvent.focus(passageWord(2));
    expect(screen.getByText("Singapore - Tên riêng")).toBeTruthy();
  });

  it("localizes the accessible name, the strip and the legend sample in zh", () => {
    renderPassage("zh");

    expect(passageWord(2).getAttribute("aria-label")).toBe("Singapore，专有名词");
    expect(screen.getByText("专有名词")).toBeTruthy();
    fireEvent.focus(passageWord(2));
    expect(screen.getByText("Singapore - 专有名词")).toBeTruthy();
  });
});
