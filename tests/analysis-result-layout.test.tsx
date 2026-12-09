// @vitest-environment jsdom
import { useReducer } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import { ResultView } from "@/features/analysis/ResultView";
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

const TEXT = "The farmers sell zeal and food.";
const ENTRIES = [
  entry(0, "the", "determiner", "A1", true),
  entry(1, "farmer", "noun", "A1"),
  entry(2, "sell", "verb", "B1"),
  entry(3, "zeal", "noun", "C2"),
  entry(4, "food", "noun", "A2"),
];
const SURFACES = ["The", "farmers", "sell", "zeal", "food"];

function buildResult(): AnalysisResult {
  const occurrences: Occurrence[] = [];
  let cursor = 0;

  SURFACES.forEach((surface, entryId) => {
    const start = TEXT.indexOf(surface, cursor);
    occurrences.push({ start, end: start + surface.length, entryId });
    cursor = start + surface.length;
  });

  return {
    analysisId: "a".repeat(64),
    text: TEXT,
    targetLanguage: "en",
    nativeLanguage: "vi",
    entries: ENTRIES,
    occurrences,
  };
}

function Harness() {
  const [selected, dispatch] = useReducer(selectionReducer, initialSelection);

  return (
    <ResultView
      result={buildResult()}
      selected={selected}
      onToggle={(entryId) => dispatch({ type: "toggle", entryId })}
    />
  );
}

function renderView(locale = "en") {
  return render(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      <Harness />
    </NextIntlClientProvider>,
  );
}

function tabs() {
  return screen.getAllByRole("tab");
}

/** Radix tabs activate on mouse down, not click. */
function openTab(tab: HTMLElement) {
  act(() => {
    fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  });
}

function passageWord(surface: string): HTMLButtonElement {
  const found = Array.from(
    document.querySelectorAll<HTMLButtonElement>("button[data-entry-id]"),
  ).find((button) => button.textContent === surface);
  if (!found) throw new Error(`no passage word ${surface}`);
  return found;
}

function panels(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[role='tabpanel']"));
}

describe("ResultView tabs (D-08)", () => {
  it("renders Text first and selected, then Words with the non-stop entry count", () => {
    renderView();

    const [text, words] = tabs();
    expect(text!.textContent).toBe(en["analysis.tabText"]);
    expect(words!.textContent).toBe("Words (4)");
    expect(text!.getAttribute("aria-selected")).toBe("true");
    expect(words!.getAttribute("aria-selected")).toBe("false");
  });

  it("localizes the tab labels in vi and zh", () => {
    renderView("vi");
    expect(tabs().map((tab) => tab.textContent)).toEqual(["Văn bản", "Từ (4)"]);

    cleanup();
    renderView("zh");
    expect(tabs().map((tab) => tab.textContent)).toEqual(["文本", "单词（4）"]);
  });

  it("keeps both panels mounted so a tab switch never drops their state", () => {
    renderView();

    expect(panels()).toHaveLength(2);
    expect(document.querySelectorAll("button[data-entry-id]")).toHaveLength(5);
    expect(document.querySelectorAll("li button")).toHaveLength(4);

    openTab(tabs()[1]!);

    expect(document.querySelectorAll("button[data-entry-id]")).toHaveLength(5);
    expect(document.querySelectorAll("li button")).toHaveLength(4);
  });

  it("hides the inactive panel below lg only and swaps on tab change", () => {
    renderView();

    const [textPanel, wordsPanel] = panels();
    expect(textPanel!.getAttribute("data-state")).toBe("active");
    expect(wordsPanel!.getAttribute("data-state")).toBe("inactive");
    for (const panel of panels()) {
      expect(panel.className).toContain("max-lg:data-[state=inactive]:hidden");
      expect(panel.hasAttribute("hidden")).toBe(false);
    }

    openTab(tabs()[1]!);

    expect(panels()[0]!.getAttribute("data-state")).toBe("inactive");
    expect(panels()[1]!.getAttribute("data-state")).toBe("active");
  });

  it("keeps the selection when switching to Words and back", () => {
    renderView();

    fireEvent.click(passageWord("sell"));
    openTab(tabs()[1]!);

    const list = panels()[1]!;
    const row = within(list)
      .getAllByRole("button", { hidden: true })
      .find((button) => button.querySelector("[data-lemma]")?.textContent === "sell")!;
    expect(row.getAttribute("aria-pressed")).toBe("true");

    openTab(tabs()[0]!);
    expect(passageWord("sell").getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps the passage roving focus stop when switching tabs", () => {
    renderView();

    act(() => passageWord("zeal").focus());
    openTab(tabs()[1]!);
    openTab(tabs()[0]!);

    expect(passageWord("zeal").tabIndex).toBe(0);
    expect(passageWord("The").tabIndex).toBe(-1);
  });

  it("uses nowrap tab triggers so a count never wraps at 320px", () => {
    renderView();

    for (const tab of tabs()) expect(tab.className).toContain("whitespace-nowrap");
  });
});

describe("ResultView layout classes (D-08, UI E3)", () => {
  it("shows the tablist below lg only", () => {
    renderView();

    expect(screen.getByRole("tablist").parentElement!.className).toContain("lg:hidden");
  });

  it("lays the panels side by side from lg", () => {
    renderView();

    const container = panels()[0]!.parentElement!;
    expect(container).toBe(panels()[1]!.parentElement);
    expect(container.className).toContain("lg:grid");
    expect(container.className).toContain("lg:grid-cols-2");
    expect(container.className).toContain("lg:gap-6");
  });

  it("scrolls each panel body vertically from lg and never horizontally", () => {
    renderView();

    const bodies = Array.from(document.querySelectorAll<HTMLElement>("[data-slot='card-content']"));
    expect(bodies).toHaveLength(2);
    for (const body of bodies) {
      expect(body.className).toContain("lg:max-h-[calc(100dvh-18rem)]");
      expect(body.className).toContain("lg:overflow-y-auto");
      expect(body.className).toContain("overflow-x-hidden");
    }
  });
});

describe("AnalysisWorkspace result shell (D-08)", () => {
  async function scan() {
    postAnalysisMock.mockResolvedValue({ ok: true, result: buildResult() });
    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <AnalysisWorkspace targetLanguage="en" targetName="English" />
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

  it("reserves pb-16 on the result view and keeps the selection bar sticky at the bottom", async () => {
    await scan();

    const main = screen.getByRole("main");
    expect(main.className).toContain("pb-16");
    expect(main.className).toContain("max-w-6xl");

    const bar = screen
      .getAllByRole("status")
      .find((node) => /selected/i.test(node.textContent ?? ""))!
      .closest("div.sticky")!;
    expect(bar.className).toContain("sticky bottom-0");
  });

  it("keeps the selection across a tab switch in the full workspace", async () => {
    await scan();

    fireEvent.click(passageWord("food"));
    openTab(tabs()[1]!);
    openTab(tabs()[0]!);

    expect(passageWord("food").getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.getAllByRole("status").some((node) => node.textContent === "1 word selected"),
    ).toBe(true);
  });
});
