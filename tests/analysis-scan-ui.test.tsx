// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import type { AnalysisEntry, AnalysisResult, Occurrence } from "@/features/analysis/types";

vi.mock("@/features/analysis/analysis-api", () => ({
  API_URL: "http://localhost:4000",
  postAnalysis: vi.fn(),
}));

import { postAnalysis } from "@/features/analysis/analysis-api";
import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";

const postAnalysisMock = postAnalysis as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

const PASSAGE = "The farmers produce fresh food every day. The produce is sold at the market.";

/** Words in reading order, each tied to its own entry (produce is two senses). */
const WORDS: { surface: string; entry: Omit<AnalysisEntry, "id" | "surface"> }[] = [
  { surface: "The", entry: base("the", "determiner", "A1", true) },
  { surface: "farmers", entry: base("farmer", "noun", "A2") },
  { surface: "produce", entry: base("produce", "verb", "A2") },
  { surface: "fresh", entry: base("fresh", "adjective", "A1") },
  { surface: "food", entry: base("food", "noun", "A1") },
  { surface: "The", entry: base("the", "determiner", "A1", true) },
  { surface: "produce", entry: base("produce", "noun", "C1") },
  { surface: "sold", entry: base("sell", "verb", "B1") },
  { surface: "market", entry: base("market", "noun", "A2") },
];

function base(
  lemma: string,
  pos: AnalysisEntry["pos"],
  cefr: AnalysisEntry["cefr"],
  stop = false,
): Omit<AnalysisEntry, "id" | "surface"> {
  return { lemma, pos, cefr, stop, meaning: null, phonetic: null, example: null };
}

function buildFixture(): AnalysisResult {
  const entries: AnalysisEntry[] = [];
  const occurrences: Occurrence[] = [];
  let cursor = 0;

  for (const word of WORDS) {
    const start = PASSAGE.indexOf(word.surface, cursor);
    const key = `${word.entry.lemma}|${word.entry.pos}`;
    let entry = entries.find((e) => `${e.lemma}|${e.pos}` === key);

    if (!entry) {
      entry = { ...word.entry, id: entries.length, surface: word.surface };
      entries.push(entry);
    }

    occurrences.push({ start, end: start + word.surface.length, entryId: entry.id });
    cursor = start + word.surface.length;
  }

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

beforeEach(() => {
  // Braced on purpose: an expression body would return the mock, which vitest
  // would then run as a cleanup callback.
  postAnalysisMock.mockReset();
});

describe("analysis scan screen empty state (SCAN-03, UI E1)", () => {
  it("disables Scan text and shows the placeholder while the textarea is empty or blank", () => {
    renderWorkspace();

    const scan = screen.getByRole("button", { name: en["analysis.scan"] }) as HTMLButtonElement;
    const textarea = screen.getByLabelText("Passage in English") as HTMLTextAreaElement;

    expect(scan.disabled).toBe(true);
    expect(textarea.placeholder).toBe("Paste a paragraph in English. At least 20 characters.");

    fireEvent.change(textarea, { target: { value: "   \n  " } });
    expect(scan.disabled).toBe(true);

    fireEvent.click(scan);
    expect(postAnalysisMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("analysis scan screen happy path (SCAN-01, SCAN-04)", () => {
  it("sends exactly the typed text and renders every occurrence as a labeled word button", async () => {
    const fixture = buildFixture();
    postAnalysisMock.mockResolvedValue({ ok: true, result: fixture });
    renderWorkspace();

    const textarea = screen.getByLabelText("Passage in English");
    fireEvent.change(textarea, { target: { value: PASSAGE } });

    const scan = screen.getByRole("button", { name: en["analysis.scan"] }) as HTMLButtonElement;
    expect(scan.disabled).toBe(false);
    fireEvent.click(scan);

    const heading = await screen.findByRole("heading", { level: 1, name: en["analysis.resultTitle"] });

    expect(postAnalysisMock).toHaveBeenCalledTimes(1);
    expect(postAnalysisMock.mock.calls[0]).toEqual([PASSAGE]);
    expect(document.activeElement).toBe(heading);

    const words = Array.from(document.querySelectorAll<HTMLButtonElement>("button[data-entry-id]"));
    expect(words).toHaveLength(fixture.occurrences.length);

    words.forEach((button, index) => {
      const occurrence = fixture.occurrences[index]!;
      const entry = fixture.entries[occurrence.entryId]!;
      const label = button.getAttribute("aria-label") ?? "";

      expect(button.textContent).toBe(PASSAGE.slice(occurrence.start, occurrence.end));
      expect(label).toContain(`level ${entry.cefr}`);
      expect(label).toContain(entry.pos);
    });

    // The two produce senses carry their own level in the accessible name.
    expect(screen.getByRole("button", { name: "produce, verb, level A2" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "produce, noun, level C1" })).toBeTruthy();

    // Non-stopword entries only: farmer, produce (verb), fresh, food, produce (noun), sell, market.
    expect(screen.getByText("Analysis ready: 7 words found.").getAttribute("role")).toBe("status");

    // Whole passage text is preserved around the buttons.
    expect(document.querySelector("p[lang='en']")?.textContent).toBe(PASSAGE);
  });

  it("keeps the passage text and shows the generic alert when the scan fails with an unknown code", async () => {
    postAnalysisMock.mockResolvedValue({ ok: false, code: "INTERNAL_ERROR" });
    renderWorkspace();

    const textarea = screen.getByLabelText("Passage in English") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: PASSAGE } });
    fireEvent.click(screen.getByRole("button", { name: en["analysis.scan"] }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["analysis.errors.generic"]);
    expect(textarea.value).toBe(PASSAGE);
    await waitFor(() =>
      expect((screen.getByRole("button", { name: en["analysis.scan"] }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
  });
});
