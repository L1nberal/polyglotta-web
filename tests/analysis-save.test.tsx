// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import { chooseOption, installSelectPolyfills, optionLabels, selectedLabel } from "./helpers-select";
import type { AnalysisEntry, AnalysisResult } from "@/features/analysis/types";
import type { CollectionSummary } from "@/features/collections/types";

vi.mock("@/features/analysis/analysis-api", () => ({
  API_URL: "http://localhost:4000",
  postAnalysis: vi.fn(),
  saveWords: vi.fn(),
  fetchPresentIds: vi.fn(),
}));

import { fetchPresentIds, postAnalysis, saveWords } from "@/features/analysis/analysis-api";
import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";
import { CollectionChoiceProvider } from "@/features/analysis/CollectionChoiceContext";

const postAnalysisMock = postAnalysis as unknown as ReturnType<typeof vi.fn>;
const saveWordsMock = saveWords as unknown as ReturnType<typeof vi.fn>;
const presentMock = fetchPresentIds as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

beforeAll(() => {
  installSelectPolyfills();
});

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

const ANALYSIS_ID = "b".repeat(64);
const DEFAULT_ID = "11111111-1111-4111-8111-111111111111";
const TRAVEL_ID = "22222222-2222-4222-8222-222222222222";

function summary(id: string, name: string | null, isDefault = false): CollectionSummary {
  return {
    id,
    name,
    isDefault,
    cardCount: 0,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  };
}

/** The API puts the default first; its stored name is null until renamed. */
const COLLECTIONS: CollectionSummary[] = [summary(DEFAULT_ID, null, true), summary(TRAVEL_ID, "Travel")];

/** "the" is a stopword (id 0); every other word appears once. */
const RESULT: AnalysisResult = {
  analysisId: ANALYSIS_ID,
  text: "The dog chased home",
  targetLanguage: "en",
  nativeLanguage: "vi",
  entries: [
    entry(0, "the", "determiner", "A1", true),
    entry(1, "dog", "noun", "A1"),
    entry(2, "chase", "verb", "A2"),
    entry(3, "home", "noun", "A1"),
  ],
  occurrences: [
    { start: 0, end: 3, entryId: 0 },
    { start: 4, end: 7, entryId: 1 },
    { start: 8, end: 14, entryId: 2 },
    { start: 15, end: 19, entryId: 3 },
  ],
};

function renderWorkspace(collections: CollectionSummary[] | null = COLLECTIONS) {
  return render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <CollectionChoiceProvider collections={collections}>
        <AnalysisWorkspace targetLanguage="en" targetName="English" />
      </CollectionChoiceProvider>
    </NextIntlClientProvider>,
  );
}

async function runScan() {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "x".repeat(25) } });
  fireEvent.click(screen.getByRole("button", { name: en["analysis.scan"] }));
  await screen.findByRole("heading", { level: 1, name: en["analysis.resultTitle"] });
}

async function scan(collections: CollectionSummary[] | null = COLLECTIONS) {
  postAnalysisMock.mockResolvedValue({ ok: true, result: RESULT });
  const view = renderWorkspace(collections);
  await runScan();
  return view;
}

function passageWord(entryId: number): HTMLButtonElement {
  const word = document.querySelector<HTMLButtonElement>(`button[data-entry-id='${entryId}']`);
  if (!word) throw new Error(`no passage word for entry ${entryId}`);
  return word;
}

function listRow(lemma: string): HTMLButtonElement {
  const row = Array.from(document.querySelectorAll("li button")).find(
    (button) => button.querySelector("[data-lemma]")?.textContent === lemma,
  );
  if (!row) throw new Error(`no list row for ${lemma}`);
  return row as HTMLButtonElement;
}

/** The Save words button: the only filled button in the bar. */
function saveButton(): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>("button[data-variant='default']");
  if (!button) throw new Error("no Save words button");
  return button;
}

function collectionSelect(): HTMLButtonElement {
  return screen.getByRole("combobox", { name: en["analysis.saveTo"] }) as HTMLButtonElement;
}

/** The label the Select shows for a fixture collection. */
const LABELS: Record<string, string> = {
  [DEFAULT_ID]: "My words (default)",
  [TRAVEL_ID]: "Travel",
};

function choose(id: string) {
  chooseOption(collectionSelect(), LABELS[id]!);
}

function statusText(): string {
  return screen
    .getAllByRole("status")
    .map((node) => node.textContent ?? "")
    .join(" | ");
}

function countText(): string {
  const node = screen
    .getAllByRole("status")
    .find((status) => /selected/i.test(status.textContent ?? ""));
  return node?.textContent ?? "";
}

describe("Save to select (COLL-02, D-05, D-06)", () => {
  it("lists every collection in API order and starts on the default", async () => {
    await scan();

    const labels = optionLabels(collectionSelect());

    expect(labels).toEqual(["My words (default)", "Travel", en["analysis.newCollectionOption"]]);
    expect(selectedLabel(collectionSelect())).toBe("My words (default)");
    expect(screen.getByText(en["analysis.saveTo"])).toBeTruthy();
  });

  it("shows a stored default name with the default suffix", async () => {
    await scan([summary(DEFAULT_ID, "Inbox", true), summary(TRAVEL_ID, "Travel")]);

    expect(optionLabels(collectionSelect())[0]).toBe("Inbox (default)");
    expect(selectedLabel(collectionSelect())).toBe("Inbox (default)");
  });

  it("starts on the default again on a fresh mount (no remembered choice)", async () => {
    const first = await scan();

    choose(TRAVEL_ID);
    expect(selectedLabel(collectionSelect())).toBe("Travel");

    first.unmount();
    await scan();

    expect(selectedLabel(collectionSelect())).toBe("My words (default)");
  });

  it("keeps the choice across Scan new text within the same mount", async () => {
    await scan();

    choose(TRAVEL_ID);
    fireEvent.click(screen.getByRole("button", { name: en["analysis.scanNew"] }));
    await runScan();

    expect(selectedLabel(collectionSelect())).toBe("Travel");
  });

  it("disables the select while a save is pending", async () => {
    let finish: (value: unknown) => void = () => {};
    saveWordsMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());

    expect(collectionSelect().disabled).toBe(true);

    await act(async () => finish({ ok: true, saved: [1] }));
    await waitFor(() => expect(collectionSelect().disabled).toBe(false));
  });
});

describe("save words (COLL-02)", () => {
  it("saves into the default collection with only the analysis id and ids sorted ascending", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1, 3] });
    await scan();

    fireEvent.click(listRow("home"));
    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());

    await waitFor(() => expect(saveWordsMock).toHaveBeenCalledTimes(1));
    expect(saveWordsMock).toHaveBeenCalledWith(DEFAULT_ID, ANALYSIS_ID, [1, 3], RESULT.entries.length);

    await waitFor(() => expect(statusText()).toContain("Saved 2 words to My words."));
    expect(statusText()).toContain("No words selected");
    expect(passageWord(1).getAttribute("aria-pressed")).toBe("false");
  });

  it("saves into the chosen collection and the outcome names and links it", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1, 3] });
    await scan();

    fireEvent.click(listRow("home"));
    fireEvent.click(passageWord(1));
    choose(TRAVEL_ID);
    fireEvent.click(saveButton());

    await waitFor(() => expect(saveWordsMock).toHaveBeenCalledTimes(1));
    expect(saveWordsMock).toHaveBeenCalledWith(TRAVEL_ID, ANALYSIS_ID, [1, 3], RESULT.entries.length);

    await waitFor(() => expect(statusText()).toContain("Saved 2 words to Travel."));

    const link = await screen.findByRole("link", { name: en["analysis.viewSaved"] });
    expect(link.getAttribute("href")).toBe(`/en/collections/${TRAVEL_ID}`);
    expect(link.className).toContain("font-semibold");
    expect(link.className).toContain("underline-offset-4");
  });

  it("keeps the message until the selection changes", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1] });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());
    await screen.findByRole("link", { name: en["analysis.viewSaved"] });

    fireEvent.click(passageWord(2));

    expect(screen.queryByRole("link", { name: en["analysis.viewSaved"] })).toBeNull();
  });

  it("clears the previous outcome when the select changes", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1] });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());
    await screen.findByRole("link", { name: en["analysis.viewSaved"] });

    choose(TRAVEL_ID);

    expect(screen.queryByRole("link", { name: en["analysis.viewSaved"] })).toBeNull();
    expect(statusText()).not.toContain("Saved 1 word");
  });

  it("ignores a second click while a save is pending", async () => {
    let finish: (value: unknown) => void = () => {};
    saveWordsMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());
    fireEvent.click(saveButton());

    expect(saveWordsMock).toHaveBeenCalledTimes(1);
    expect(saveButton().disabled).toBe(true);
    expect(saveButton().textContent).toBe(en["auth.pending"]);
    expect(
      (screen.getByRole("button", { name: en["analysis.clearSelection"] }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    await act(async () => finish({ ok: true, saved: [1] }));
    await waitFor(() => expect(statusText()).toContain("Saved 1 word"));
  });

  it("disables Save words at zero selected", async () => {
    await scan();

    expect(saveButton().disabled).toBe(true);

    fireEvent.click(passageWord(1));
    expect(saveButton().disabled).toBe(false);

    fireEvent.click(passageWord(1));
    expect(saveButton().disabled).toBe(true);
    expect(saveWordsMock).not.toHaveBeenCalled();
  });
});

describe("no collection list", () => {
  it("replaces the select with collectionsError and disables Save when the list failed to load", async () => {
    await scan(null);

    fireEvent.click(passageWord(1));

    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(en["analysis.collectionsError"]);
    expect(saveButton().disabled).toBe(true);

    fireEvent.click(saveButton());
    expect(saveWordsMock).not.toHaveBeenCalled();
  });

  it("shows no Save to group and disables Save words outside the provider", async () => {
    postAnalysisMock.mockResolvedValue({ ok: true, result: RESULT });
    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <AnalysisWorkspace targetLanguage="en" targetName="English" />
      </NextIntlClientProvider>,
    );
    await runScan();

    fireEvent.click(passageWord(1));

    expect(screen.queryByRole("combobox")).toBeNull();
    expect(saveButton().disabled).toBe(true);
    expect(saveWordsMock).not.toHaveBeenCalled();
  });
});

describe("saved and already-saved entries (UI E5)", () => {
  it("keeps a saved passage word muted but selectable (D-10 supersedes the locked state)", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1] });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());
    await screen.findByRole("link", { name: en["analysis.viewSaved"] });

    const word = passageWord(1);
    expect(word.getAttribute("aria-disabled")).toBeNull();
    expect(word.classList.contains("bg-muted")).toBe(true);
    expect(word.className).toContain("underline");
    expect(word.className).not.toContain("ring-primary");
    expect(word.getAttribute("aria-label")).toContain(en["analysis.badgeSaved"]);

    fireEvent.click(word);

    expect(countText()).toBe("1 word selected");
    expect(passageWord(1).getAttribute("aria-pressed")).toBe("true");
    expect(listRow("dog").getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps the selection indicator, the Saved badge and the toggle on a saved list row", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1] });
    await scan();

    fireEvent.click(listRow("dog"));
    fireEvent.click(saveButton());
    await screen.findByRole("link", { name: en["analysis.viewSaved"] });

    const row = listRow("dog");
    expect(row.getAttribute("aria-disabled")).toBeNull();
    expect(row.textContent).toContain(en["analysis.badgeSaved"]);
    expect(row.textContent).toContain("A1");
    expect(row.querySelector("svg")).not.toBeNull();

    fireEvent.click(row);

    expect(listRow("dog").getAttribute("aria-pressed")).toBe("true");
    expect(passageWord(1).getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps an Already saved row and passage word selectable and lets the selected treatment win", async () => {
    presentMock.mockResolvedValue({ ok: true, entryIds: [1] });
    await scan();
    await waitFor(() => expect(listRow("dog").textContent).toContain(en["analysis.badgeAlready"]));

    const row = listRow("dog");
    expect(row.getAttribute("aria-disabled")).toBeNull();
    expect(row.querySelector("svg")).not.toBeNull();
    expect(passageWord(1).getAttribute("aria-disabled")).toBeNull();
    expect(passageWord(1).getAttribute("aria-label")).toContain(en["analysis.badgeAlready"]);

    fireEvent.click(row);

    expect(listRow("dog").getAttribute("aria-pressed")).toBe("true");
    expect(passageWord(1).getAttribute("aria-pressed")).toBe("true");
    expect(passageWord(1).className).toContain("ring-primary");
    expect(passageWord(1).classList.contains("bg-muted")).toBe(false);
    expect(listRow("dog").textContent).toContain(en["analysis.badgeAlready"]);
  });

  it("tracks saved words per collection: another collection offers the word unmarked", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1] });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());
    await screen.findByRole("link", { name: en["analysis.viewSaved"] });
    expect(passageWord(1).classList.contains("bg-muted")).toBe(true);

    choose(TRAVEL_ID);
    expect(passageWord(1).classList.contains("bg-muted")).toBe(false);

    choose(DEFAULT_ID);
    expect(passageWord(1).classList.contains("bg-muted")).toBe(true);
  });

  it("shows the already-present hint in the strip on focus, with the collection name", async () => {
    presentMock.mockResolvedValue({ ok: true, entryIds: [1] });
    await scan();
    await waitFor(() => expect(listRow("dog").textContent).toContain(en["analysis.badgeAlready"]));

    act(() => passageWord(1).focus());

    expect(
      screen.getByText(/Already in My words\. Selecting it saves another card\./),
    ).toBeTruthy();

    act(() => passageWord(3).focus());
    expect(screen.queryByText(/Selecting it saves another card/)).toBeNull();
  });

  it("shows the saved-this-visit hint in the strip", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1] });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());
    await screen.findByRole("link", { name: en["analysis.viewSaved"] });

    act(() => passageWord(1).focus());

    expect(
      screen.getByText(/Saved to My words\. Selecting it saves another card\./),
    ).toBeTruthy();
  });

  it("adds the extra-card note when the save includes a word already in the collection", async () => {
    presentMock.mockResolvedValue({ ok: true, entryIds: [1] });
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1, 2] });
    await scan();
    await waitFor(() => expect(listRow("dog").textContent).toContain(en["analysis.badgeAlready"]));

    fireEvent.click(passageWord(1));
    fireEvent.click(passageWord(2));
    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(statusText()).toContain(
        "1 of them was already in this collection, so it now has an extra card.",
      ),
    );
    expect(statusText()).toContain("Saved 2 words to My words.");
  });

  it("adds no extra-card note when none of the saved words was present", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1, 2] });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(passageWord(2));
    fireEvent.click(saveButton());
    await screen.findByRole("link", { name: en["analysis.viewSaved"] });

    expect(statusText()).not.toContain("extra card");
  });

  it("counts a re-save of a word saved earlier this visit as an extra card", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1] });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());
    await screen.findByRole("link", { name: en["analysis.viewSaved"] });

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());

    await waitFor(() => expect(saveWordsMock).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(statusText()).toContain(
        "1 of them was already in this collection, so it now has an extra card.",
      ),
    );
  });

  it("makes every word and row aria-disabled and ignores clicks while saving", async () => {
    let finish: (value: unknown) => void = () => {};
    saveWordsMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(saveButton());

    for (const word of document.querySelectorAll("button[data-entry-id]")) {
      expect(word.getAttribute("aria-disabled")).toBe("true");
    }
    for (const row of document.querySelectorAll("li button")) {
      expect(row.getAttribute("aria-disabled")).toBe("true");
    }

    fireEvent.click(passageWord(2));
    fireEvent.click(listRow("home"));
    expect(countText()).toBe("1 word selected");

    await act(async () => finish({ ok: true, saved: [1] }));
    await waitFor(() => expect(statusText()).toContain("Saved 1 word"));
  });
});

describe("save failures keep the selection (UI E10 error)", () => {
  const cases: Array<[string, string]> = [
    ["ANALYSIS_NOT_FOUND", "analysis.errors.expired"],
    ["COLLECTION_RATE_LIMITED", "collections.errors.rateLimited"],
    ["CARD_LIMIT_REACHED", "collections.errors.cardLimitReached"],
    ["INTERNAL_ERROR", "analysis.errors.saveFailed"],
    ["NETWORK_ERROR", "analysis.errors.saveFailed"],
  ];

  it.each(cases)("%s shows %s as an alert, keeps the selection and re-enables Save", async (code, key) => {
    saveWordsMock.mockResolvedValue({ ok: false, code });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(passageWord(2));
    fireEvent.click(saveButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en[key]);
    expect(countText()).toBe("2 words selected");
    expect(saveButton().disabled).toBe(false);
    expect(collectionSelect().disabled).toBe(false);
    expect(passageWord(1).getAttribute("aria-disabled")).not.toBe("true");
  });

  it("ANALYSIS_CHANGED says the words were just updated and keeps the selection", async () => {
    saveWordsMock.mockResolvedValue({ ok: false, code: "ANALYSIS_CHANGED" });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(passageWord(3));
    fireEvent.click(saveButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["analysis.errors.changed"]);
    expect(en["analysis.errors.changed"]).toBe("The words were just updated. Check your selection and save again.");
    expect(countText()).toBe("2 words selected");
  });

  it("COLLECTION_NOT_FOUND shows collectionGone, drops the collection, reselects the default and keeps the selection", async () => {
    saveWordsMock.mockResolvedValue({ ok: false, code: "COLLECTION_NOT_FOUND" });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(passageWord(2));
    choose(TRAVEL_ID);
    fireEvent.click(saveButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["analysis.errors.collectionGone"]);

    const select = collectionSelect();
    expect(optionLabels(select)).not.toContain("Travel");
    expect(selectedLabel(select)).toBe("My words (default)");
    expect(countText()).toBe("2 words selected");
    expect(saveButton().disabled).toBe(false);
    // The reselect must not wipe the explanation.
    expect(screen.getByRole("alert").textContent).toBe(en["analysis.errors.collectionGone"]);
  });

  it("never silently falls back into the default after COLLECTION_NOT_FOUND (prohibition COLL-02)", async () => {
    saveWordsMock.mockResolvedValue({ ok: false, code: "COLLECTION_NOT_FOUND" });
    await scan();

    fireEvent.click(passageWord(1));
    choose(TRAVEL_ID);
    fireEvent.click(saveButton());
    await screen.findByRole("alert");

    expect(saveWordsMock).toHaveBeenCalledTimes(1);
    expect(saveWordsMock).toHaveBeenCalledWith(TRAVEL_ID, ANALYSIS_ID, [1], RESULT.entries.length);
  });
});

describe("per-collection Already saved marks (D-10, Pitfall 6)", () => {
  const ALREADY = en["analysis.badgeAlready"]!;
  const SAVED = en["analysis.badgeSaved"]!;

  it("marks a present entry in the list and the passage for the chosen collection", async () => {
    presentMock.mockImplementation(async (collectionId: string) => ({
      ok: true,
      entryIds: collectionId === DEFAULT_ID ? [1] : [],
    }));
    await scan();

    await waitFor(() => expect(listRow("dog").textContent).toContain(ALREADY));
    expect(presentMock).toHaveBeenCalledWith(DEFAULT_ID, ANALYSIS_ID);
    expect(listRow("dog").textContent).toContain("A1");
    expect(passageWord(1).classList.contains("bg-muted")).toBe(true);
    expect(listRow("home").textContent).not.toContain(ALREADY);
    expect(passageWord(3).classList.contains("bg-muted")).toBe(false);
  });

  it("drops the marks on a select change and ignores a late answer for the old collection", async () => {
    let answerDefault: (value: unknown) => void = () => {};
    let answerTravel: (value: unknown) => void = () => {};
    presentMock.mockImplementation((collectionId: string) =>
      collectionId === DEFAULT_ID
        ? new Promise((resolve) => (answerDefault = resolve))
        : new Promise((resolve) => (answerTravel = resolve)),
    );
    await scan();

    choose(TRAVEL_ID);
    await waitFor(() => expect(presentMock).toHaveBeenCalledWith(TRAVEL_ID, ANALYSIS_ID));

    // The default's answer arrives after the switch: it must not mark anything.
    await act(async () => answerDefault({ ok: true, entryIds: [1] }));
    expect(listRow("dog").textContent).not.toContain(ALREADY);

    await act(async () => answerTravel({ ok: true, entryIds: [3] }));
    expect(listRow("home").textContent).toContain(ALREADY);
    expect(listRow("dog").textContent).not.toContain(ALREADY);
  });

  it("removes the marks the moment the select changes", async () => {
    presentMock.mockImplementation(async (collectionId: string) =>
      collectionId === DEFAULT_ID ? { ok: true, entryIds: [1] } : new Promise(() => {}),
    );
    await scan();
    await waitFor(() => expect(listRow("dog").textContent).toContain(ALREADY));

    choose(TRAVEL_ID);

    expect(listRow("dog").textContent).not.toContain(ALREADY);
    expect(passageWord(1).classList.contains("bg-muted")).toBe(false);
  });

  it("shows no marks, no alert and keeps Save enabled when the lookup fails", async () => {
    presentMock.mockResolvedValue({ ok: false });
    await scan();

    fireEvent.click(passageWord(1));

    await waitFor(() => expect(presentMock).toHaveBeenCalled());
    expect(listRow("dog").textContent).not.toContain(ALREADY);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(saveButton().disabled).toBe(false);
  });

  it("marks words saved this visit per collection", async () => {
    saveWordsMock.mockResolvedValue({ ok: true, saved: [1, 3] });
    await scan();

    fireEvent.click(passageWord(1));
    fireEvent.click(passageWord(3));
    fireEvent.click(saveButton());
    await screen.findByRole("link", { name: en["analysis.viewSaved"] });

    expect(listRow("dog").textContent).toContain(SAVED);
    expect(listRow("home").textContent).toContain(SAVED);

    choose(TRAVEL_ID);
    expect(listRow("dog").textContent).not.toContain(SAVED);
    expect(listRow("home").textContent).not.toContain(SAVED);

    choose(DEFAULT_ID);
    expect(listRow("dog").textContent).toContain(SAVED);
    expect(listRow("home").textContent).toContain(SAVED);
  });

  it("makes no present lookup outside a CollectionChoiceProvider", async () => {
    postAnalysisMock.mockResolvedValue({ ok: true, result: RESULT });
    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <AnalysisWorkspace targetLanguage="en" targetName="English" />
      </NextIntlClientProvider>,
    );
    await runScan();

    expect(presentMock).not.toHaveBeenCalled();
    expect(listRow("dog").textContent).not.toContain(ALREADY);
  });
});
